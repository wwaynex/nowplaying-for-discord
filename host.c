#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <wchar.h>

#define HOST_NAME "com.scpresence.host"
#define EXT_ID "hklcomlhdpjgbapeofdkmadagdddkein"
#define FIREFOX_ID "sc-presence@local"

static HANDLE discord = INVALID_HANDLE_VALUE;
static char connected_id[32] = "";
static int nonce = 0;

static int read_all(HANDLE h, void *buf, DWORD n)
{
    char *p = buf;
    while (n > 0) {
        DWORD got = 0;
        if (!ReadFile(h, p, n, &got, NULL) || got == 0)
            return 0;
        p += got;
        n -= got;
    }
    return 1;
}

static int write_all(HANDLE h, const void *buf, DWORD n)
{
    const char *p = buf;
    while (n > 0) {
        DWORD put = 0;
        if (!WriteFile(h, p, n, &put, NULL) || put == 0)
            return 0;
        p += put;
        n -= put;
    }
    return 1;
}

static void discord_close(void)
{
    if (discord != INVALID_HANDLE_VALUE)
        CloseHandle(discord);
    discord = INVALID_HANDLE_VALUE;
    connected_id[0] = '\0';
}

static int discord_send(DWORD op, const char *json)
{
    DWORD header[2] = { op, (DWORD)strlen(json) };
    if (!write_all(discord, header, sizeof header) || !write_all(discord, json, header[1]))
        return 0;

    DWORD reply[2];
    if (!read_all(discord, reply, sizeof reply))
        return 0;

    char skip[1024];
    while (reply[1] > 0) {
        DWORD chunk = reply[1] < sizeof skip ? reply[1] : (DWORD)sizeof skip;
        if (!read_all(discord, skip, chunk))
            return 0;
        reply[1] -= chunk;
    }
    return reply[0] == 1;
}

static int discord_connect(const char *client_id)
{
    if (discord != INVALID_HANDLE_VALUE && strcmp(connected_id, client_id) == 0)
        return 1;
    discord_close();

    char handshake[96];
    snprintf(handshake, sizeof handshake, "{\"v\":1,\"client_id\":\"%s\"}", client_id);

    for (int i = 0; i < 10; i++) {
        char name[64];
        snprintf(name, sizeof name, "\\\\.\\pipe\\discord-ipc-%d", i);
        discord = CreateFileA(name, GENERIC_READ | GENERIC_WRITE, 0, NULL, OPEN_EXISTING, 0, NULL);
        if (discord == INVALID_HANDLE_VALUE)
            continue;
        if (discord_send(0, handshake)) {
            snprintf(connected_id, sizeof connected_id, "%s", client_id);
            return 1;
        }
        discord_close();
    }
    return 0;
}

static void set_activity(const char *client_id, const char *activity)
{
    if (strcmp(activity, "null") == 0 && discord == INVALID_HANDLE_VALUE)
        return;

    size_t size = strlen(activity) + 128;
    char *msg = malloc(size);
    if (!msg)
        return;

    snprintf(msg, size,
             "{\"cmd\":\"SET_ACTIVITY\",\"args\":{\"pid\":%lu,\"activity\":%s},\"nonce\":\"%d\"}",
             (unsigned long)GetCurrentProcessId(), activity, ++nonce);

    for (int attempt = 0; attempt < 2; attempt++) {
        if (!discord_connect(client_id))
            break;
        if (discord_send(1, msg))
            break;
        discord_close();
    }
    free(msg);
}

static int read_client_id(const char *msg, char *id, size_t size)
{
    const char *start = strstr(msg, "\"c\":\"");
    if (!start)
        return 0;
    start += 5;

    size_t n = 0;
    while (start[n] >= '0' && start[n] <= '9')
        n++;
    if (n == 0 || n >= size || start[n] != '"')
        return 0;

    memcpy(id, start, n);
    id[n] = '\0';
    return 1;
}

static void run_host(void)
{
    HANDLE in = GetStdHandle(STD_INPUT_HANDLE);

    for (;;) {
        DWORD len;
        if (!read_all(in, &len, sizeof len) || len == 0 || len > 65536)
            break;

        char *msg = malloc(len + 1);
        if (!msg || !read_all(in, msg, len)) {
            free(msg);
            break;
        }
        msg[len] = '\0';

        char id[32];
        char *activity = strstr(msg, "\"a\":");
        char *end = strrchr(msg, '}');
        if (read_client_id(msg, id, sizeof id) && activity && end && end > activity) {
            *end = '\0';
            set_activity(id, activity + 4);
        }
        free(msg);
    }
    discord_close();
}

enum { MSG_DONE, MSG_ERROR };

static const wchar_t *text(int id)
{
    static const wchar_t *en[] = {
        L"Done! Now load the extension in your browser.\nIf you move this exe, run it again.",
        L"Could not create files next to the exe.\nMove the exe to a normal folder and run it again."
    };
    static const wchar_t *uk[] = {
        L"Готово! Тепер завантаж розширення в браузер.\nЯкщо перемістиш exe, запусти його ще раз.",
        L"Не вдалося створити файли поруч з exe.\nПеренеси exe у звичайну папку й запусти знову."
    };
    static const wchar_t *ru[] = {
        L"Готово! Теперь загрузи расширение в браузер.\nЕсли переместишь exe, запусти его ещё раз.",
        L"Не получилось создать файлы рядом с exe.\nПеренеси exe в обычную папку и запусти снова."
    };

    switch (PRIMARYLANGID(GetUserDefaultUILanguage())) {
    case LANG_UKRAINIAN:
        return uk[id];
    case LANG_RUSSIAN:
        return ru[id];
    default:
        return en[id];
    }
}

static int write_manifest(const wchar_t *path, const char *exe_name, const char *allowed)
{
    FILE *f = _wfopen(path, L"wb");
    if (!f)
        return 0;
    fprintf(f,
            "{\n"
            "  \"name\": \"" HOST_NAME "\",\n"
            "  \"description\": \"NowPlaying for Discord\",\n"
            "  \"path\": \"%s\",\n"
            "  \"type\": \"stdio\",\n"
            "  %s\n"
            "}\n",
            exe_name, allowed);
    fclose(f);
    return 1;
}

static void set_registry(const wchar_t *key_path, const wchar_t *value)
{
    HKEY key;
    if (RegCreateKeyExW(HKEY_CURRENT_USER, key_path, 0, NULL, 0, KEY_SET_VALUE, NULL, &key, NULL) == ERROR_SUCCESS) {
        RegSetValueExW(key, NULL, 0, REG_SZ, (const BYTE *)value,
                       (DWORD)((lstrlenW(value) + 1) * sizeof(wchar_t)));
        RegCloseKey(key);
    }
}

static void install(void)
{
    wchar_t exe[MAX_PATH], chrome_json[MAX_PATH], firefox_json[MAX_PATH];
    GetModuleFileNameW(NULL, exe, MAX_PATH);

    lstrcpyW(chrome_json, exe);
    lstrcpyW(wcsrchr(chrome_json, L'\\') + 1, L"host-chrome.json");
    lstrcpyW(firefox_json, exe);
    lstrcpyW(wcsrchr(firefox_json, L'\\') + 1, L"host-firefox.json");

    char exe_name[MAX_PATH * 3];
    WideCharToMultiByte(CP_UTF8, 0, wcsrchr(exe, L'\\') + 1, -1, exe_name, sizeof exe_name, NULL, NULL);

    if (!write_manifest(chrome_json, exe_name, "\"allowed_origins\": [\"chrome-extension://" EXT_ID "/\"]") ||
        !write_manifest(firefox_json, exe_name, "\"allowed_extensions\": [\"" FIREFOX_ID "\"]")) {
        MessageBoxW(NULL, text(MSG_ERROR), L"NowPlaying for Discord", MB_ICONERROR);
        return;
    }

    const wchar_t *chromium[] = {
        L"Software\\Google\\Chrome\\NativeMessagingHosts\\com.scpresence.host",
        L"Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.scpresence.host",
        L"Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\com.scpresence.host",
        L"Software\\Vivaldi\\NativeMessagingHosts\\com.scpresence.host",
        L"Software\\Chromium\\NativeMessagingHosts\\com.scpresence.host",
    };
    for (int i = 0; i < 5; i++)
        set_registry(chromium[i], chrome_json);
    set_registry(L"Software\\Mozilla\\NativeMessagingHosts\\com.scpresence.host", firefox_json);

    MessageBoxW(NULL, text(MSG_DONE), L"NowPlaying for Discord", MB_ICONINFORMATION);
}

int main(int argc, char **argv)
{
    (void)argv;
    if (argc > 1) {
        run_host();
    } else {
        FreeConsole();
        install();
    }
    return 0;
}
