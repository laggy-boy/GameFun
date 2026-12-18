#include <iostream>
#include <iomanip>
#include <cstdlib>
#include <ctime>
#include <windows.h>
#include <conio.h>
#include <string>
#include <sstream>
#include <limits>
#include <vector>
#include <utility>
#include <algorithm>
#include <objbase.h>
#include <oleauto.h>
#include <winhttp.h>

using namespace std;

void petSleep(unsigned long duration);
int petGetch();
void showMenuSong();


int food;
int points = 0;
const int TAX_INTERVAL = 2 * 60 * 60;
time_t nextTaxAt = 0;
time_t lastTaxAt = 0;
bool aiTimersPaused = false;

bool collectTax(time_t now)
{
    if (aiTimersPaused) return false;
    if (nextTaxAt == 0) { nextTaxAt = now + TAX_INTERVAL; return false; }
    if (now < nextTaxAt) return false;
    time_t periods = (now - nextTaxAt) / TAX_INTERVAL + 1;
    lastTaxAt = nextTaxAt + (periods - 1) * TAX_INTERVAL;
    nextTaxAt += periods * TAX_INTERVAL;
    points = 0;
    return true;
}
void showTaxCountdown()
{
    time_t now = time(0);
    collectTax(now);
    int remaining = int(nextTaxAt - now);
    if (remaining < 0) remaining = 0;
    cout << "[Next tax: " << remaining / 3600 << ":"
         << setfill('0') << setw(2) << (remaining % 3600) / 60 << ":"
         << setw(2) << remaining % 60 << setfill(' ') << "]\n\n";
}

const string foodNames[3] = {"Kibble", "Tuna", "Fancy feast"};
const int foodPrices[3] = {50, 200, 300};
const int foodPower[3] = {50, 50, 100};
int foodStock[3] = {2, 0, 0};
const int foodCooldown[3] = {0, 2 * 3600, 3 * 3600};
time_t foodReadyAt[3] = {0, 0, 0};

int cooldownRemaining(int item, time_t now)
{
    return foodReadyAt[item] > now ? int(foodReadyAt[item] - now) : 0;
}

void showFoodCooldown(int item)
{
    int left = cooldownRemaining(item, time(0));
    if (item == 0) cout << " | No cooldown";
    else if (left == 0) cout << " | Ready (" << foodCooldown[item] / 3600 << "h cooldown after use)";
    else cout << " | Ready in " << left / 3600 << "h "
              << (left % 3600) / 60 << "m " << left % 60 << "s";
}
int hunger = 0;
char chose;

string tasks[10];
int taskCount = 0;

const int HUNGER_INTERVAL = 8 * 60 * 60; // Default: eight hours.
int hungerInterval = HUNGER_INTERVAL;
const int foodBonusHours[3] = {0, 1, 2};

time_t lastHunger;
time_t lastQuote;
bool sleeping = false;
bool petDeathPending = false;
time_t sleepDeadline = 0;
const int SLEEP_GRACE = 24 * 60 * 60;

void toggleSleep(time_t now)
{
    bool wakingFromGrace = sleeping && hunger >= 150 && sleepDeadline != 0;
    sleeping = !sleeping;
    sleepDeadline = 0;
    if (!sleeping) {
        // Ordinary sleep keeps the countdown and any food bonus intact.
        // Waking from the 150-hunger grace period gives one hour to feed.
        if (wakingFromGrace) {
            hungerInterval = 60 * 60; // Preserve the one-hour rescue window.
            lastHunger = now;
        }
        lastQuote = now;
    }
    else if (hunger >= 150) sleepDeadline = now + SLEEP_GRACE;
}

// Process elapsed time before input so a missed deadline cannot be bypassed.
bool updatePetTime(time_t now)
{
    if (sleeping && sleepDeadline != 0) return now >= sleepDeadline;
    while (now - lastHunger >= hungerInterval) {
        lastHunger += hungerInterval;
        hungerInterval = HUNGER_INTERVAL;
        hunger += 50;
        if (hunger >= 150) {
            hunger = 150;
            if (!sleeping) return true;
            sleepDeadline = lastHunger + SLEEP_GRACE;
            return now >= sleepDeadline;
        }
    }
    return false;
}

string currentQuote = "meow.";

void newCatQuote()
{
    if (hunger <= 20)
    {
        string quotes[6] = {
            "meow.",
            "I am happy :3",
            "Life is good.",
            "I believe in you, owner.",
            "Do your tasks! I will watch.",
            "Productivity is temporary. Cat is forever."
        };

        currentQuote = quotes[rand() % 6];
    }
    else if (hunger <= 50)
    {
        string quotes[6] = {
            "Owner...?",
            "Can I have a snack?",
            "My bowl is looking suspiciously empty.",
            "I could eat.",
            "Perhaps one small snack?",
            "Meow... food?"
        };

        currentQuote = quotes[rand() % 6];
    }
    else if (hunger < 100)
    {
        string quotes[6] = {
            "Owner... my bowl is empty again...",
            "I checked my bowl twice... still empty.",
            "I'm getting really hungry...",
            "Did you forget my food?",
            "Please feed me...",
            "I can see the bottom of my bowl..."
        };

        currentQuote = quotes[rand() % 6];
    }
    else
    {
        string quotes[6] = {
            "Owner...?",
            "I'm really hungry...",
            "You didn't forget about me... right?",
            "My bowl is still empty...",
            "Please... just a little food...",
            "I don't feel so good..."
        };

        currentQuote = quotes[rand() % 6];
    }
}

void drawPetFace(int frame)
{
    // Six one-second frames. All poses use five rows to keep the HUD steady.
    frame = frame % 6;
    bool blink = frame == 2;
    const char* ears = frame == 4 ? "       /\\_/|" : "       /\\_/\\";
    const char* tail = frame < 3 ? "  ~" : " ~ ";
    cout << ears << endl;
    if (sleeping)
    {
        const char* dreams[6] = {"z", "zz", "Zzz", "zz", "z", "..."};
        cout << (frame % 2 ? "      ( -.- )  " : "      ( u.u )  ")
             << dreams[frame] << endl;
        cout << "       > ^ <" << endl;
        cout << (frame % 2 ? "      (_____)~" : "      (_____) ~") << endl;
        cout << "       SLEEPING" << endl;
    }
    else if (hunger <= 20)
    {
        cout << (blink ? "      ( -.- )" : frame == 4 ? "      ( ^o^ )" : "      ( ^.^ )") << endl;
        cout << (frame == 3 ? "       > w <" : "       > ^ <") << endl;
        cout << (frame == 4 ? "      /|   |" : "       |   |") << tail << endl;
        cout << "       HAPPY!" << endl;
    }
    else if (hunger <= 50)
    {
        cout << (blink ? "      ( -.- )" : frame == 3 ? "      ( O.o )" : "      ( o.o )") << endl;
        cout << "       > ^ <" << endl;
        cout << "       |   |" << tail << endl;
        cout << "       NORMAL" << endl;
    }
    else
    {
        cout << (blink ? "      ( ;.; )" : frame == 4 ? "      ( T_T )" : "      ( T.T )") << endl;
        cout << (frame == 3 ? "       > o <" : "       > ^ <") << endl;
        cout << "       |___|" << tail << endl;
        cout << "       HUNGRY!" << endl;
    }
}

void petFace()
{
    drawPetFace(int(time(0) % 6));
}

void showTasks()
{
    cout << endl;
    cout << "---------- TO-DO LIST ----------" << endl;

    if (taskCount == 0)
    {
        cout << "No tasks yet!" << endl;
    }
    else
    {
        for (int i = 0; i < taskCount; i++)
        {
            cout << "[" << i + 1 << "] "
                 << tasks[i] << endl;
        }
    }

    cout << "--------------------------------" << endl;
}

void screen()
{
    system("cls");

    int passed = time(0) - lastHunger;
    int remaining = hungerInterval - passed;

    if (remaining < 0)
    {
        remaining = 0;
    }

    cout << "==================================" << endl;
    cout << " *Shadow the Cat Termigotchi Pet*" << endl;
    cout << "==================================" << endl;

    cout << endl;

    petFace();

    cout << endl;

    cout << "Cat: \"" << (sleeping ? "Zzz..." : currentQuote) << "\"" << endl;

    cout << endl;

    cout << "Hunger: " << hunger << "/150" << endl;
    cout << "Food: " << foodStock[0] << " kibble, " << foodStock[1]
         << " tuna, " << foodStock[2] << " fancy feast" << endl;
    if (sleeping) cout << "STATUS: SLEEPING - Press P to wake up" << endl;
    if (sleeping && sleepDeadline != 0)
        remaining = int(sleepDeadline - time(0));
    if (remaining < 0) remaining = 0;

    cout << (sleeping && sleepDeadline != 0 ? "Wake before: " : "Next hunger: ")
         << remaining / 3600 << ":"
         << setfill('0') << setw(2) << (remaining % 3600) / 60 << ":"
         << setw(2) << remaining % 60 << setfill(' ') << endl;

    time_t now = time(0);
    tm* local = localtime(&now);
    char clockText[40];
    if (local != 0 && strftime(clockText, sizeof(clockText), "%I:%M:%S %p", local) > 0)
        cout << "Time: " << clockText << endl;


    showTaxCountdown();
    showMenuSong();

    showTasks();

    cout << endl;

    if (!sleeping)
    {
    cout << "[F] Feed pet" << endl;
    cout << "[S] Cat food shop" << endl;
    cout << "[M] Minigames" << endl;
    cout << "[U] Music player" << endl;
    cout << "[C] Chat with Shadow (local AI)" << endl;
    cout << "[B] Budget app" << endl;
    cout << "[A] Add task" << endl;
    cout << "[D] Delete task" << endl;
    }
    cout << "[P] " << (sleeping ? "Wake up" : "Sleep") << endl;
    cout << "[Q] Quit" << endl;

    cout << "==================================" << endl;
}

// Freeze pet timers while using the shop, feeding menu, or minigame.
void finishPetMenu(time_t started)
{
    time_t duration = time(0) - started;
    lastHunger += duration;
    lastQuote += duration;
}

// Change this folder if your MP3 files are stored elsewhere.
const string MUSIC_FOLDER = "C:\\Users\\migue\\Music";
vector<string> musicTracks;
int musicIndex = -1;
bool musicPlaying = false;
bool musicPaused = false;
string musicMessage = "Press P to play.";

string menuSongLabel()
{
    if (!musicPlaying || musicIndex < 0 || musicIndex >= int(musicTracks.size())) return "";
    string title = musicTracks[musicIndex];
    string::size_type dot = title.find_last_of('.');
    if (dot != string::npos) title.erase(dot);
    return "[" + title + (musicPaused ? " - Paused]" : "]");
}

void showMenuSong()
{
    string label = menuSongLabel();
    if (!label.empty()) cout << "Currently playing: " << label << "\n\n";
}

IDispatch* musicEngine = NULL;
bool musicComStarted = false;

void pumpMusicEvents()
{
    MSG message;
    while (PeekMessageA(&message, NULL, 0, 0, PM_REMOVE)) {
        TranslateMessage(&message);
        DispatchMessageA(&message);
    }
}

void petSleep(unsigned long duration)
{
    while (duration > 0) {
        collectTax(time(0));
        pumpMusicEvents();
        unsigned long slice = duration > 20 ? 20 : duration;
        Sleep(slice);
        duration -= slice;
    }
}

int petGetch()
{
    while (!_kbhit()) petSleep(20);
    int key = _getch();
    collectTax(time(0));
    return key;
}

bool musicResult(HRESULT result, const char* action)
{
    if (SUCCEEDED(result)) return true;
    ostringstream message;
    message << "Music error during " << action << ": 0x" << hex << (unsigned long)result;
    musicMessage = message.str();
    return false;
}

HRESULT musicInvoke(IDispatch* object, const wchar_t* name, WORD flags,
                    VARIANT* args = NULL, unsigned int count = 0, VARIANT* result = NULL)
{
    if (!object) return E_POINTER;
    LPOLESTR member = const_cast<LPOLESTR>(name);
    DISPID id;
    const IID noInterface = {0, 0, 0, {0,0,0,0,0,0,0,0}};
    HRESULT hr = object->GetIDsOfNames(noInterface, &member, 1, LOCALE_USER_DEFAULT, &id);
    if (FAILED(hr)) return hr;
    DISPPARAMS parameters = {args, NULL, count, 0};
    DISPID propertyPut = DISPID_PROPERTYPUT;
    if (flags & DISPATCH_PROPERTYPUT) {
        parameters.rgdispidNamedArgs = &propertyPut;
        parameters.cNamedArgs = 1;
    }
    return object->Invoke(id, noInterface, LOCALE_USER_DEFAULT, flags,
                          &parameters, result, NULL, NULL);
}

IDispatch* musicChild(const wchar_t* property)
{
    VARIANT result;
    VariantInit(&result);
    HRESULT hr = musicInvoke(musicEngine, property, DISPATCH_PROPERTYGET, NULL, 0, &result);
    IDispatch* child = NULL;
    if (SUCCEEDED(hr) && result.vt == VT_DISPATCH && result.pdispVal) {
        child = result.pdispVal;
        child->AddRef();
    }
    VariantClear(&result);
    return child;
}

bool musicControl(const wchar_t* action)
{
    IDispatch* controls = musicChild(L"controls");
    HRESULT hr = musicInvoke(controls, action, DISPATCH_METHOD);
    if (controls) controls->Release();
    return musicResult(hr, "playback control");
}

void closeMusic()
{
    if (musicEngine) musicControl(L"stop");
    musicPlaying = false;
    musicPaused = false;
}

void shutdownMusic()
{
    closeMusic();
    if (musicEngine) { musicEngine->Release(); musicEngine = NULL; }
    if (musicComStarted) { CoUninitialize(); musicComStarted = false; }
}

int musicVolume = 10;
bool musicMuted = false;

int clampMusicVolume(int value)
{
    if (value < 0) return 0;
    if (value > 100) return 100;
    return value;
}

bool applyMusicVolume(int volume, bool muted)
{
    if (!musicEngine) return true;
    IDispatch* settings = musicChild(L"settings");
    VARIANT value;
    VariantInit(&value);
    value.vt = VT_I4;
    value.lVal = volume;
    HRESULT hr = musicInvoke(settings, L"volume", DISPATCH_PROPERTYPUT, &value, 1);
    if (SUCCEEDED(hr)) {
        value.vt = VT_BOOL;
        value.boolVal = muted ? VARIANT_TRUE : VARIANT_FALSE;
        hr = musicInvoke(settings, L"mute", DISPATCH_PROPERTYPUT, &value, 1);
    }
    if (settings) settings->Release();
    return musicResult(hr, "setting volume");
}

void changeMusicVolume(int change)
{
    int next = clampMusicVolume(musicVolume + change);
    if (applyMusicVolume(next, false)) {
        musicVolume = next;
        musicMuted = false;
    }
}

void showMusicVolume()
{
    cout << "Volume: [";
    for (int i = 0; i < 20; ++i)
        cout << (i < musicVolume / 5 ? '=' : ' ');
    cout << "] " << musicVolume << "%" << (musicMuted ? " (MUTED)" : "") << "\n";
}

bool initializeMusic()
{
    if (musicEngine) return true;
    if (!musicComStarted) {
        HRESULT hr = CoInitializeEx(NULL, COINIT_APARTMENTTHREADED);
        if (!musicResult(hr, "audio initialization")) return false;
        musicComStarted = true;
    }
    CLSID playerClass;
    HRESULT hr = CLSIDFromProgID(L"WMPlayer.OCX", &playerClass);
    const IID dispatchInterface = {0x00020400,0,0,{0xC0,0,0,0,0,0,0,0x46}};
    if (SUCCEEDED(hr))
        hr = CoCreateInstance(playerClass, NULL, CLSCTX_INPROC_SERVER,
                              dispatchInterface, reinterpret_cast<void**>(&musicEngine));
    if (!musicResult(hr, "opening Windows Media Player Legacy (enable it in Windows Optional Features)"))
        return false;
    IDispatch* settings = musicChild(L"settings");
    VARIANT loopArgs[2];
    VariantInit(&loopArgs[0]); VariantInit(&loopArgs[1]);
    // COM passes method arguments in reverse order.
    loopArgs[0].vt = VT_BOOL; loopArgs[0].boolVal = VARIANT_TRUE;
    loopArgs[1].vt = VT_BSTR; loopArgs[1].bstrVal = SysAllocString(L"loop");
    hr = loopArgs[1].bstrVal ? musicInvoke(settings, L"setMode", DISPATCH_METHOD, loopArgs, 2) : E_OUTOFMEMORY;
    VariantClear(&loopArgs[1]);
    if (settings) settings->Release();
    if (!musicResult(hr, "enabling loop")) {
        musicEngine->Release(); musicEngine = NULL;
        return false;
    }
    if (!applyMusicVolume(musicVolume, musicMuted)) {
        musicEngine->Release(); musicEngine = NULL;
        return false;
    }
    return true;
}

void scanMusic()
{
    musicTracks.clear();
    WIN32_FIND_DATAA file;
    HANDLE search = FindFirstFileA((MUSIC_FOLDER + "\\*.mp3").c_str(), &file);
    if (search == INVALID_HANDLE_VALUE) return;
    do {
        if (!(file.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY))
            musicTracks.push_back(file.cFileName);
    } while (FindNextFileA(search, &file));
    FindClose(search);
    sort(musicTracks.begin(), musicTracks.end());
}

void playMusicTrack(int index)
{
    closeMusic();
    if (musicTracks.empty()) {
        musicMessage = "No MP3 files found. Check the folder and press R to rescan.";
        return;
    }
    if (!initializeMusic()) return;
    int trackCount = int(musicTracks.size());
    musicIndex = ((index % trackCount) + trackCount) % trackCount;
    string path = MUSIC_FOLDER + "\\" + musicTracks[musicIndex];
    int length = MultiByteToWideChar(CP_ACP, 0, path.c_str(), -1, NULL, 0);
    if (length <= 0) { musicMessage = "Cannot read this song's filename."; return; }
    vector<wchar_t> widePath(length);
    MultiByteToWideChar(CP_ACP, 0, path.c_str(), -1, &widePath[0], length);
    VARIANT url;
    VariantInit(&url);
    url.vt = VT_BSTR;
    url.bstrVal = SysAllocString(&widePath[0]);
    if (!url.bstrVal) { musicMessage = "Not enough memory for the song path."; return; }
    HRESULT hr = musicInvoke(musicEngine, L"URL", DISPATCH_PROPERTYPUT, &url, 1);
    VariantClear(&url);
    if (!musicResult(hr, "loading song")) return;
    if (!musicControl(L"play")) return;
    musicPlaying = true;
    musicMessage = "Playback requested (current song loops).";
}

void musicPlayer()
{
    time_t started = time(0);
    if (musicTracks.empty()) scanMusic();
    while (true) {
        system("cls");
        cout << "========== SHADOW'S MUSIC PLAYER ==========\n";
        cout << "Folder: " << MUSIC_FOLDER << "\n";
        cout << "MP3 files: " << musicTracks.size() << "\n";
        if (musicIndex >= 0 && musicIndex < int(musicTracks.size()))
            cout << "Song: " << musicTracks[musicIndex] << "\n";
        showMusicVolume();
        cout << musicMessage << "\n\n";
        cout << "[P] Play / Pause / Resume\n[N] Next song\n[V] Previous song\n[S] Stop\n";
        cout << "[+] Louder  [-] Quieter (5%)  [M] Mute / Unmute\n";
        cout << "[R] Rescan folder\n[B] Back (music keeps playing)\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        if (key == 'p' || key == 'P') {
            if (!musicPlaying) playMusicTrack(musicIndex < 0 ? 0 : musicIndex);
            else if (musicControl(musicPaused ? L"play" : L"pause")) {
                musicPaused = !musicPaused;
                musicMessage = musicPaused ? "Paused." : "Playing (current song loops).";
            }
        }
        else if (key == '+' || key == '=') changeMusicVolume(5);
        else if (key == '-') changeMusicVolume(-5);
        else if (key == 'm' || key == 'M') {
            if (applyMusicVolume(musicVolume, !musicMuted)) musicMuted = !musicMuted;
        }
        else if (key == 'n' || key == 'N') playMusicTrack(musicIndex + 1);
        else if (key == 'v' || key == 'V') playMusicTrack(musicIndex < 0 ? -1 : musicIndex - 1);
        else if (key == 's' || key == 'S') { closeMusic(); musicMessage = "Stopped."; }
        else if (key == 'r' || key == 'R') {
            closeMusic(); scanMusic(); musicIndex = -1;
            musicMessage = "Folder rescanned. Press P to play.";
        }
    }
    finishPetMenu(started);
}

int maximumCasinoBet()
{
    int roomForBet = (numeric_limits<int>::max() - points) / 2;
    return points < roomForBet ? points : roomForBet;
}

// A jackpot adds twice the bet; a loss subtracts the bet.
bool settleCasino(int bet, int first, int second, int third)
{
    collectTax(time(0));
    if (bet <= 0 || bet > maximumCasinoBet())
        return false;
    if (first == second && second == third) points += bet * 2;
    else points -= bet;
    return true;
}

void casino()
{
    time_t started = time(0);
    while (true)
    {
        system("cls");
        cout << "========== SHADOW'S CASINO ==========\n";
        showTaxCountdown();
        cout << "Shop points: " << points << " | Pet timer paused\n";
        cout << "JACKPOT: Three matching numbers add 2x your bet to your points!\n";
        cout << "Anything else: lose your bet. [B] Back\n\n";
        if (points == 0)
        {
            cout << "Earn some points in Snake first! Press any key to return.\n";
            petGetch();
            break;
        }
        if (maximumCasinoBet() == 0)
        {
            cout << "No room for a jackpot payout! Spend points in the shop first.\n";
            cout << "Press any key to return.";
            petGetch();
            break;
        }
        cout << "Enter your bet (1-" << maximumCasinoBet() << "), or B to return: ";
        string entry;
        if (!getline(cin, entry)) { cin.clear(); break; }
        collectTax(time(0));
        if (entry == "b" || entry == "B") break;
        istringstream input(entry);
        int bet;
        char extra;
        if (!(input >> bet) || (input >> extra) || bet <= 0 || bet > maximumCasinoBet())
        {
            cout << "Choose a whole number from 1 to " << maximumCasinoBet() << ".\n";
            petSleep(1200);
            continue;
        }
        int first = rand() % 3 + 1;
        int second = rand() % 3 + 1;
        int third = rand() % 3 + 1;
        cout << "\nLETS GOOO!\n[ " << first << " | ";
        petSleep(200);
        cout << second << " | ";
        petSleep(200);
        cout << third << " ]\n";
        if (!settleCasino(bet, first, second, third)) {
            cout << "Tax collected! Your balance changed; spin cancelled.\n";
            cout << "Press any key to continue.";
            petGetch();
            continue;
        }
        if (first == second && second == third)
            cout << "JACKPOT! I CAN'T STOP WINNING! +" << bet * 2 << " shop points!\n";
        else
            cout << "Dang it! Lost " << bet << " points.\n";
        cout << "Shop points: " << points << "\n";
        cout << "[R] Another spin | Any other key: Back\n";
        char choice = petGetch();
        if (choice != 'r' && choice != 'R') break;
    }
    finishPetMenu(started);
}

void shop()
{
    time_t started = time(0);
    while (true)
    {
        system("cls");
        cout << "========== CAT FOOD SHOP ==========\n";
        cout << "Points: " << points << " | Pet timer paused\n\n";
        for (int i = 0; i < 3; ++i)
        {
            cout << "[" << i + 1 << "] " << foodNames[i]
                 << " - " << foodPrices[i] << " points, -" << foodPower[i]
                 << " hunger";
            if (i != 0) cout << ", +" << foodBonusHours[i] << "h";
            showFoodCooldown(i);
            cout << "\n\n";
        }
        cout << "[B] Back\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        int item = key - '1';
        if (item < 0 || item >= 3) continue;
        if (points < foodPrices[item])
            cout << "Not enough points! Play [M] from the main menu.\n";
        else
        {
            points -= foodPrices[item];
            ++foodStock[item];
            cout << "Bought " << foodNames[item] << "! Use [F] to feed Shadow.\n";
        }
        petSleep(1200);
    }
    finishPetMenu(started);
}

const int SNAKE_W = 20;
const int SNAKE_H = 12;
const int SNAKE_MAX = SNAKE_W * SNAKE_H;

bool snakeOccupies(const int x[], const int y[], int length, int px, int py)
{
    for (int i = 0; i < length; ++i)
        if (x[i] == px && y[i] == py) return true;
    return false;
}

void placeApple(const int x[], const int y[], int length, int &ax, int &ay)
{
    do {
        ax = rand() % SNAKE_W;
        ay = rand() % SNAKE_H;
    } while (snakeOccupies(x, y, length, ax, ay));
}

// Returns false on collision. Moving into the departing tail is allowed.
bool moveSnake(int x[], int y[], int &length, int dx, int dy, bool grow)
{
    int nx = x[0] + dx;
    int ny = y[0] + dy;
    if (nx < 0 || nx >= SNAKE_W || ny < 0 || ny >= SNAKE_H) return false;
    if (snakeOccupies(x, y, length - (grow ? 0 : 1), nx, ny)) return false;
    if (grow) ++length;
    for (int i = length - 1; i > 0; --i) {
        x[i] = x[i - 1];
        y[i] = y[i - 1];
    }
    x[0] = nx;
    y[0] = ny;
    return true;
}

void minigame()
{
    time_t started = time(0);
    int x[SNAKE_MAX] = {10, 9, 8};
    int y[SNAKE_MAX] = {6, 6, 6};
    int length = 3, dx = 1, dy = 0, apples = 0;
    int ax, ay;
    placeApple(x, y, length, ax, ay);
    system("cls");
    cout << "SNAKE: Shadow's apple hunt!\n";
    cout << "WASD or arrow keys to steer. Avoid walls and your tail.\n";
    cout << "Each apple earns 10 shop points. [B] returns with your points.\n";
    cout << "Pet timer pauses while playing. Press any key to start.\n";
    petGetch();
    bool playing = true;
    while (playing)
    {
        system("cls");
        cout << "SNAKE | Apples: " << apples << " | Earned: " << apples * 10 << " points\n";
        cout << "WASD / arrows | [B] Back | Pet timer paused\n";
        for (int row = -1; row <= SNAKE_H; ++row) {
            for (int col = -1; col <= SNAKE_W; ++col) {
                char tile = ' ';
                if (row == -1 || row == SNAKE_H || col == -1 || col == SNAKE_W) tile = '#';
                else if (col == x[0] && row == y[0]) tile = '@';
                else if (snakeOccupies(x, y, length, col, row)) tile = 'o';
                else if (col == ax && row == ay) tile = '*';
                cout << tile;
            }
            cout << '\n';
        }
        int nextDx = dx, nextDy = dy;
        // Compare all inputs against this tick's direction to prevent reversals.
        for (int tick = 0; tick < 15 && playing; ++tick) {
            if (_kbhit()) {
                int key = petGetch();
                if (key == 0 || key == 224) {
                    int arrow = petGetch();
                    key = arrow == 72 ? 'w' : arrow == 80 ? 's' :
                          arrow == 75 ? 'a' : arrow == 77 ? 'd' : 0;
                }
                if (key == 'b' || key == 'B') playing = false;
                else if ((key == 'w' || key == 'W') && dy != 1) { nextDx=0; nextDy=-1; }
                else if ((key == 's' || key == 'S') && dy != -1) { nextDx=0; nextDy=1; }
                else if ((key == 'a' || key == 'A') && dx != 1) { nextDx=-1; nextDy=0; }
                else if ((key == 'd' || key == 'D') && dx != -1) { nextDx=1; nextDy=0; }
            }
            petSleep(10);
        }
        if (!playing) break;
        dx = nextDx; dy = nextDy;
        bool ate = x[0] + dx == ax && y[0] + dy == ay;
        if (!moveSnake(x, y, length, dx, dy, ate)) break;
        if (ate) {
            ++apples;
            if (length == SNAKE_MAX) {
                cout << "You filled the board!\n";
                break;
            }
            placeApple(x, y, length, ax, ay);
        }
    }
    points += apples * 10;
    cout << "\nGame over! Earned " << apples * 10 << " points. Total: " << points << "\n";
    cout << "Press any key to return to Shadow.";
    while (_kbhit()) petGetch();
    petGetch();
    finishPetMenu(started);
}

// Award complete one-minute intervals; retain the partial interval.
const int AFK_INTERVAL = 60;
int awardAfkPoints(time_t now, time_t &lastAward)
{
    collectTax(now);
    if (lastTaxAt > lastAward) lastAward = lastTaxAt;
    if (now < lastAward) { lastAward = now; return 0; }
    time_t intervals = (now - lastAward) / AFK_INTERVAL;
    if (intervals == 0) return 0;
    int available = numeric_limits<int>::max() - points;
    int reward = intervals > available / 10 ? (available / 10) * 10 : int(intervals) * 10;
    points += reward;
    lastAward += intervals * AFK_INTERVAL;
    return reward;
}

void afkMode()
{
    time_t started = time(0);
    time_t lastAward = started;
    time_t lastDraw = 0;
    while (true) {
        time_t now = time(0);
        if (updatePetTime(now)) {
            petDeathPending = true;
            return;
        }
        awardAfkPoints(now, lastAward);
        if (now != lastDraw) {
            system("cls");
            cout << "========== AFK MODE ==========\n\n";
            petFace();
            cout << "\nHunger: " << hunger << "/150\n\n";
            int remaining = hungerInterval - int(now - lastHunger);
            if (remaining < 0) remaining = 0;
            cout << "Next hunger: " << remaining / 3600 << ":"
                 << setfill('0') << setw(2) << (remaining % 3600) / 60 << ":"
                 << setw(2) << remaining % 60 << setfill(' ') << "\n\n";
            tm* local = localtime(&now);
            char clockText[40];
            if (local != NULL && strftime(clockText, sizeof(clockText), "%I:%M:%S %p", local) > 0)
                cout << "Time: " << clockText << "\n\n";
            cout << "[Next reward: " << AFK_INTERVAL - int(now - lastAward) << " seconds]\n\n";
            cout << "[Points: " << points << "]\n\n";
            showTaxCountdown();
            cout << "[B] Back to minigames (keep your points)\n";
            lastDraw = now;
        }
        if (_kbhit()) {
            char key = petGetch();
            if (key == 'b' || key == 'B') break;
        }
        petSleep(100);
    }
}

void awardGamePoints(int reward)
{
    collectTax(time(0));
    int room = numeric_limits<int>::max() - points;
    points += reward > room ? room : reward;
}

int guessReward(int attempts)
{
    return attempts == 1 ? 20 : attempts == 2 ? 10 : 5;
}

void guessNumberGame()
{
    time_t started = time(0);
    int secret = rand() % 5 + 1;
    int attempts = 0;
    system("cls");
    cout << "========== GUESS THE NUMBER ==========\n\n";
    cout << "Shadow picked a number from 1 to 5! You have 3 guesses.\n";
    cout << "Win on guess 1/2/3: earn 20/10/5 shop points.\n";
    cout << "Pet timer paused. [B] Back with no reward.\n\n";
    bool won = false;
    while (attempts < 3) {
        cout << "Guess " << attempts + 1 << "/3: press [1]-[5].\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') {
            finishPetMenu(started);
            return;
        }
        if (key < '1' || key > '5') {
            cout << "Please choose 1 to 5.\n";
            continue;
        }
        int guess = key - '0';
        ++attempts;
        if (guess == secret) {
            int reward = guessReward(attempts);
            awardGamePoints(reward);
            cout << "Correct! The number was " << secret << ".\n";
            cout << "You earned " << reward << " points in " << attempts << " guess(es)!\n";
            won = true;
            break;
        }
        cout << (guess < secret ? "Too low!\n" : "Too high!\n");
    }
    if (!won) cout << "Out of guesses! Shadow's number was " << secret << ".\n";
    cout << "Shop points: " << points << "\nPress any key to return.";
    petGetch();
    finishPetMenu(started);
}

// Original controls: 1 = scissors, 2 = paper, 3 = rock.
// Return 1 for a player win, 0 for a draw, -1 for Shadow's win.
int rpsResult(int player, int shadow)
{
    if (player == shadow) return 0;
    if ((player == 1 && shadow == 2) || (player == 2 && shadow == 3)
        || (player == 3 && shadow == 1)) return 1;
    return -1;
}

void rockPaperScissorsGame()
{
    time_t started = time(0);
    const char* choices[3] = {"Scissors", "Paper", "Rock"};
    int playerScore = 0;
    int shadowScore = 0;
    while (playerScore < 5 && shadowScore < 5) {
        system("cls");
        cout << "========== ROCK PAPER SCISSORS ==========\n\n";
        cout << "You: " << playerScore << " | Shadow: " << shadowScore << "\n\n";
        cout << "First to 5 wins! Win the match for 50 shop points.\n";
        cout << "Pet timer paused. Leaving early gives no reward.\n\n";
        cout << "[3] Rock\n\n[2] Paper\n\n[1] Scissors\n\n[B] Back\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') {
            finishPetMenu(started);
            return;
        }
        if (key < '1' || key > '3') continue;
        int player = key - '0';
        int shadow = rand() % 3 + 1;
        cout << "\nYou chose " << choices[player - 1]
             << ". Shadow chose " << choices[shadow - 1] << ".\n";
        int result = rpsResult(player, shadow);
        if (result == 1) { ++playerScore; cout << "You win this round!\n"; }
        else if (result == -1) { ++shadowScore; cout << "Shadow wins this round!\n"; }
        else cout << "Draw! No score change.\n";
        cout << "Score: You " << playerScore << " - " << shadowScore << " Shadow\n";
        if (playerScore < 5 && shadowScore < 5) {
            cout << "Press any key for the next round.";
            petGetch();
        }
    }
    if (playerScore == 5) {
        awardGamePoints(50);
        cout << "\nYou won the match! +50 shop points!\n";
    }
    else cout << "\nShadow won the match! Better luck next time, owner.\n";
    cout << "Shop points: " << points << "\nPress any key to return.";
    petGetch();
    finishPetMenu(started);
}

int quickDrawReward(unsigned long reactionMs)
{
    if (reactionMs <= 1000) return 100;
    if (reactionMs <= 1500) return 50;
    if (reactionMs <= 2000) return 25;
    return 10;
}

bool quickDrawWins(unsigned long elapsedMs, unsigned long limitMs)
{
    return elapsedMs < limitMs;
}

const int QUICK_DRAW_COOLDOWN = 60 * 60;
time_t quickDrawReadyAt = 0;

int quickDrawCooldownRemaining(time_t now)
{
    return quickDrawReadyAt > now ? int(quickDrawReadyAt - now) : 0;
}

void finishQuickDraw(time_t started, bool roundStarted)
{
    // A played or abandoned duel starts the cooldown. Merely opening it does not.
    if (roundStarted) quickDrawReadyAt = time(0) + QUICK_DRAW_COOLDOWN;
    finishPetMenu(started);
}

void quickDrawGame()
{
    time_t started = time(0);
    bool roundStarted = false;
    int cooldown = quickDrawCooldownRemaining(started);
    if (cooldown > 0) {
        system("cls");
        cout << "========== SHADOW'S QUICK DRAW ==========\n\n";
        cout << "Not ready! Next duel in " << cooldown / 3600 << "h "
             << (cooldown % 3600) / 60 << "m " << cooldown % 60 << "s.\n\n";
        cout << "Press any key to return.";
        petGetch();
        finishQuickDraw(started, roundStarted);
        return;
    }
    // Random reaction windows from 350 to 3000 ms in 50 ms steps.
    unsigned long limitMs = 350 + (rand() % 54) * 50;
    system("cls");
    cout << "========== SHADOW'S QUICK DRAW ==========\n\n";
    cout << "Shadow draws in " << limitMs / 1000 << "."
         << setfill('0') << setw(2) << (limitMs % 1000) / 10 << setfill(' ')
         << " seconds after FIRE!\n";
    cout << "Win reward depends on YOUR reaction time:\n";
    cout << "Up to 1.00s: 100 | Up to 1.50s: 50 | Up to 2.00s: 25 | Slower: 10\n\n";
    cout << "Wait for FIRE!, then press SPACE before Shadow!\n";
    cout << "Shooting early loses. One-hour cooldown after each duel.\n";
    cout << "Pet timer paused | [B] Back\n\n";
    cout << "Press any key to get ready..." << flush;
    char ready = petGetch();
    if (ready == 'b' || ready == 'B') { finishQuickDraw(started, roundStarted); return; }
    roundStarted = true;
    while (_kbhit()) _getch();
    cout << "\n\nShadow reaches for his hat... WAIT...\n" << flush;
    unsigned long delay = 2000 + rand() % 3001;
    DWORD waitingStarted = GetTickCount();
    bool early = false;
    while (DWORD(GetTickCount() - waitingStarted) < delay) {
        if (_kbhit()) {
            char key = _getch();
            if (key == 'b' || key == 'B') { finishQuickDraw(started, roundStarted); return; }
            if (key == ' ') { early = true; break; }
        }
        petSleep(5);
    }
    // Inputs buffered before the cue still count as early shots.
    while (!early && _kbhit()) {
        char key = _getch();
        if (key == 'b' || key == 'B') { finishQuickDraw(started, roundStarted); return; }
        if (key == ' ') early = true;
    }
    if (early) cout << "\nFOUL! You fired before the signal. No points.\n";
    else {
        cout << "\n*** FIRE! ***\n" << flush;
        DWORD fireStarted = GetTickCount();
        bool shot = false;
        unsigned long elapsed = limitMs;
        while (DWORD(GetTickCount() - fireStarted) < limitMs) {
            if (_kbhit()) {
                DWORD pressedAt = GetTickCount();
                char key = _getch();
                if (key == 'b' || key == 'B') { finishQuickDraw(started, roundStarted); return; }
                if (key == ' ') {
                    elapsed = DWORD(pressedAt - fireStarted);
                    shot = true;
                    break;
                }
            }
            petSleep(5);
        }
        if (shot) {
            cout << "Reaction: " << elapsed << " ms\n";
        }
        if (shot && quickDrawWins(elapsed, limitMs)) {
            int reward = quickDrawReward(elapsed);
            awardGamePoints(reward);
            cout << "YOU WON! +" << reward << " shop points!\n";
        }
        else cout << "Too slow! Shadow won the duel. No points.\n";
    }
    cout << "\nShop points: " << points << "\n";
    // Let the shot key's auto-repeat settle before returning to the menus.
    petSleep(500);
    while (_kbhit()) _getch();
    cout << "Press any key to return." << flush;
    petGetch();
    finishQuickDraw(started, roundStarted);
}

int coinFlipResult()
{
    return rand() % 2 + 1;
}

void coinFlipGame()
{
    time_t started = time(0);
    while (true) {
        system("cls");
        cout << "========== COIN FLIP ==========\n\n";
        cout << "Ask a yes/no question! 1 = YES, 2 = NO.\n\n";
        cout << "[F] Flip coin\n\n[B] Back\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        if (key != 'f' && key != 'F') continue;
        const char* frames[4] = {"( YES )", "  ||  ", "( NO  )", "  |   "};
        for (int frame = 0; frame < 16; ++frame) {
            system("cls");
            cout << "========== COIN FLIP ==========\n\n";
            cout << "Flipping...\n\n       " << frames[frame % 4] << "\n" << flush;
            petSleep(70 + frame * 12);
        }
        int result = coinFlipResult();
        system("cls");
        cout << "========== COIN FLIP ==========\n\n";
        cout << "       ( " << (result == 1 ? "YES" : "NO") << " )\n\n";
        cout << "Result: " << result << " = " << (result == 1 ? "YES!" : "NO!") << "\n\n";
        cout << "Press any key to continue." << flush;
        petGetch();
    }
    finishPetMenu(started);
}

void drawCylinder(int chamber)
{
    HANDLE console = GetStdHandle(STD_OUTPUT_HANDLE);
    CONSOLE_SCREEN_BUFFER_INFO info;
    cout << flush;
    if (!GetConsoleScreenBufferInfo(console, &info)) return;
    COORD saved = info.dwCursorPosition;
    int left = info.srWindow.Right - 23;
    if (left < 0) left = 0;
    int top = saved.Y;
    if (top + 10 >= info.dwSize.Y) return;
    const char* outline[] = {
        "      .---------.     ",
        "    /             \\   ",
        "   /               \\  ",
        "  |                 | ",
        "  |                 | ",
        "  |       (O)       | ",
        "  |                 | ",
        "   \\               /  ",
        "    \\             /   ",
        "      '---------'     "
    };
    for (int i = 0; i < 10; ++i) {
        COORD pos;
        pos.X = static_cast<SHORT>(left);
        pos.Y = static_cast<SHORT>(top + i);
        SetConsoleCursorPosition(console, pos);
        cout << outline[i] << flush;
    }
    int x[6] = {9,15,15,9,3,3};
    int y[6] = {1,3,6,8,6,3};
    for (int i = 0; i < 6; ++i) {
        COORD pos;
        pos.X = static_cast<SHORT>(left + x[i] - 1);
        pos.Y = static_cast<SHORT>(top + y[i]);
        SetConsoleCursorPosition(console, pos);
        SetConsoleTextAttribute(console, i + 1 == chamber
            ? FOREGROUND_RED | FOREGROUND_GREEN | FOREGROUND_INTENSITY
            : info.wAttributes);
        cout << (i + 1 == chamber ? ">(" : " (") << i + 1 << ")" << flush;
    }
    SetConsoleTextAttribute(console, info.wAttributes);
    // Place text beneath the drawing so narrow consoles do not overlap it.
    COORD below = saved;
    below.Y = static_cast<SHORT>(top + 10);
    SetConsoleCursorPosition(console, below);
}

// Keyboard waits keep the music engine and the tax timer running.
bool cylinderEnterOrBack()
{
    while (true) {
        int key = petGetch();
        if (key == 'b' || key == 'B') return false;
        if (key == '\r' || key == '\n') return true;
    }
}

int peekCylinder(bool &lookUsed, int currentChamber)
{
    if (lookUsed) return 0;
    if (currentChamber >= 6) return -1;
    lookUsed = true;
    return currentChamber + 1;
}

bool cylinderRoundInput(bool &lookUsed, int loadedChamber, int currentChamber)
{
    while (true) {
        int key = petGetch();
        if (key == 'b' || key == 'B') return false;
        if (key == '\r' || key == '\n') return true;
        if (key == 'l' || key == 'L') {
            int revealed = peekCylinder(lookUsed, currentChamber);
            if (revealed > 0)
                cout << "\nNext chamber (" << revealed << "): "
                     << (revealed == loadedChamber ? "LOADED" : "EMPTY") << "\n";
            else if (revealed == -1)
                cout << "\nThere is no next chamber after chamber 6.\n";
            else
                cout << "\nYou already used your one look this round!\n";
            cout << "[ENTER] Continue | [B] Quit & collect\n" << flush;
        }
    }
}

bool cylinderLoaded(int chamber, int loadedChamber)
{
    return chamber == loadedChamber;
}

int cylinderQuitReward(int nextChamber, int loadedChamber)
{
    int distance = loadedChamber - nextChamber;
    if (distance == 0) return 100;
    if (distance == 1) return 50;
    return 0;
}

void collectCylinderReward(int nextChamber, int loadedChamber)
{
    int reward = cylinderQuitReward(nextChamber, loadedChamber);
    awardGamePoints(reward);
    cout << "\nYou quit before chamber " << nextChamber << ".\n";
    cout << "The loaded chamber was " << loadedChamber << ".\n";
    cout << "Collected: " << reward << " points!\n";
    cout << "Shop points: " << points << "\n\n";
    cout << "Press ENTER to return..." << flush;
    cylinderEnterOrBack();
}

void cylinderGame()
{
    time_t started = time(0);
    // One roll for the entire round. Never reroll after a click.
    const int loadedChamber = rand() % 6 + 1;
    bool lookUsed = false;
    for (int chamber = 1; chamber <= 6; ++chamber) {
        system("cls");
        cout << "========== CYLINDER ROULETTE ==========\n\n";
        cout << "Pet timer paused | [B] Quit & collect\n\n";
        cout << "Quit with the loaded chamber next: 100 points.\n";
        cout << "Two pulls away: 50 points. Farther away: 0.\n\n";
        cout << "[L] Inspect next chamber | " << (lookUsed ? "Used" : "1 use available") << "\n\n";
        drawCylinder(chamber);
        cout << "\nCURRENT CHAMBER: " << chamber << "\n\n";
        cout << "Press ENTER to pull the trigger..." << flush;
        if (!cylinderRoundInput(lookUsed, loadedChamber, chamber)) {
            collectCylinderReward(chamber, loadedChamber);
            finishPetMenu(started);
            return;
        }
        cout << "\nPulling the trigger..." << flush;
        petSleep(2000);
        if (cylinderLoaded(chamber, loadedChamber)) {
            cout << "\nBANG! Game over. No points this round.\n";
            break;
        }
        cout << "\n*click* You survived!\n\n";
        cout << "Next chamber: " << chamber + 1 << "\n";
        cout << "Press ENTER to continue, L to look, or B to quit & collect..." << flush;
        if (!cylinderRoundInput(lookUsed, loadedChamber, chamber)) {
            collectCylinderReward(chamber + 1, loadedChamber);
            finishPetMenu(started);
            return;
        }
    }
    cout << "\nPress ENTER to return to minigames..." << flush;
    cylinderEnterOrBack();
    finishPetMenu(started);
}

const unsigned long FISHING_HOOK_MS = 1500;

int fishingReward(int roll)
{
    if (roll <= 65) return 10;
    if (roll <= 90) return 25;
    return 50;
}

bool fishingHooked(unsigned long elapsedMs)
{
    return elapsedMs < FISHING_HOOK_MS;
}

void drawFishingPond(int frame)
{
    cout << "       /\\_/\\       |\n";
    cout << "      ( o.o )------|\n";
    cout << "       > ^ <       |\n";
    cout << "      ____         |\n";
    cout << "__________\\________o________\n";
    cout << (frame % 2 ? " ~  ~   ~  (   )  ~   ~  ~\n" : "  ~   ~  ~ ( o )   ~  ~   \n");
}

void fishingGame()
{
    time_t started = time(0);
    while (true) {
        system("cls");
        cout << "========== FISHING WITH SHADOW ==========\n\n";
        drawFishingPond(0);
        cout << "\nShop points: " << points << "\n\n";
        cout << "[F] Cast your line\n\n[B] Back\n\n";
        cout << "Wait for BITE!, then press SPACE within 1.50 seconds.\n";
        cout << "Reel early and the fish escapes!\n";
        cout << "Small fish: 10 | Big fish: 25 | Golden fish: 50 points\n";
        cout << "Pet timer paused\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        if (key != 'f' && key != 'F') continue;
        unsigned long waitMs = 2500 + rand() % 3501;
        DWORD castAt = GetTickCount();
        DWORD lastFrame = castAt - 300;
        int frame = 0;
        bool early = false;
        while (DWORD(GetTickCount() - castAt) < waitMs) {
            if (_kbhit()) {
                int input = _getch();
                if (input == 'b' || input == 'B') { finishPetMenu(started); return; }
                if (input == ' ') { early = true; break; }
            }
            DWORD now = GetTickCount();
            if (DWORD(now - lastFrame) >= 300) {
                system("cls");
                cout << "========== FISHING WITH SHADOW ==========\n\n";
                drawFishingPond(frame++);
                cout << "\nWaiting for a bite... [B] Back\n" << flush;
                lastFrame = now;
            }
            petSleep(10);
        }
        // A press queued before BITE is an early reel, not a catch.
        while (!early && _kbhit()) {
            int input = _getch();
            if (input == 'b' || input == 'B') { finishPetMenu(started); return; }
            if (input == ' ') early = true;
        }
        if (early) cout << "\nToo early! You scared the fish away.\n";
        else {
            cout << "\n*** BITE! Press SPACE! ***\n" << flush;
            DWORD biteAt = GetTickCount();
            bool caught = false;
            while (DWORD(GetTickCount() - biteAt) < FISHING_HOOK_MS) {
                if (_kbhit()) {
                    DWORD pressedAt = GetTickCount();
                    int input = _getch();
                    if (input == 'b' || input == 'B') { finishPetMenu(started); return; }
                    if (input == ' ') {
                        caught = fishingHooked(DWORD(pressedAt - biteAt));
                        break;
                    }
                }
                petSleep(10);
            }
            if (caught) {
                int reward = fishingReward(rand() % 100 + 1);
                const char* fish = reward == 10 ? "small fish" : reward == 25 ? "big fish" : "GOLDEN FISH";
                awardGamePoints(reward);
                cout << "\nYou caught a " << fish << "! +" << reward << " points!\n";
                cout << "Cat: \"Nice catch, owner!\"\n";
            }
            else cout << "\nToo slow! The fish got away.\n";
        }
        cout << "\nShop points: " << points << "\n";
        petSleep(500);
        while (_kbhit()) _getch();
        cout << "Press any key to continue." << flush;
        petGetch();
    }
    finishPetMenu(started);
}

struct DailyWord {
    const char* word;
    const char* meaning;
    const char* example;
};

const DailyWord dailyWords[] = {
    {"Serendipity", "Finding something good by chance.", "Finding my favorite song in an old playlist was serendipity."},
    {"Resilient", "Able to recover after difficulty.", "The resilient seedling grew after the storm."},
    {"Curious", "Eager to learn or discover.", "Shadow was curious about the moving coin."},
    {"Tranquil", "Calm and peaceful.", "The lake was tranquil at sunrise."},
    {"Persevere", "Keep trying despite difficulty.", "I will persevere until my program works."},
    {"Vivid", "Bright, clear, or easy to imagine.", "I have a vivid memory of that childhood game."},
    {"Empathy", "Understanding another person's feelings.", "She listened with empathy when her friend felt sad."},
    {"Whimsical", "Playful and unusual in an imaginative way.", "A cat running an arcade is a whimsical idea."},
    {"Diligent", "Working carefully and steadily.", "The diligent student checked each calculation."},
    {"Solace", "Comfort during sadness or difficulty.", "He found solace in quiet music."},
    {"Adapt", "Change to suit a new situation.", "We adapt the menu to fit the screen."},
    {"Glimmer", "A faint or unsteady light.", "A glimmer appeared across the water."},
    {"Candid", "Honest and direct.", "She gave a candid answer about her progress."},
    {"Ingenious", "Clever and inventive.", "His ingenious solution used only three buttons."},
    {"Nostalgia", "Affectionate longing for the past.", "The old game filled me with nostalgia."},
    {"Tenacious", "Determined and unwilling to give up.", "The tenacious player tried the level again."},
    {"Nuance", "A small but meaningful difference.", "The melody changed with a subtle nuance."},
    {"Gratitude", "A feeling of thankfulness.", "I expressed gratitude for my friend's help."},
    {"Lucid", "Clear and easy to understand.", "The teacher gave a lucid explanation."},
    {"Ponder", "Think carefully about something.", "I paused to ponder the next move."},
    {"Radiant", "Shining brightly or showing happiness.", "Her radiant smile lit up the room."},
    {"Humble", "Modest about your importance or achievements.", "He stayed humble after winning the tournament."},
    {"Intrepid", "Brave when facing something difficult.", "The intrepid explorer entered the cave."},
    {"Savor", "Enjoy something slowly and fully.", "I took a moment to savor my tea."},
    {"Coherent", "Clear, logical, and connected.", "We arranged the ideas into a coherent story."},
    {"Ethereal", "Delicate and seeming almost otherworldly.", "The piano had an ethereal sound."},
    {"Resourceful", "Good at finding ways to solve problems.", "The resourceful builder reused spare parts."},
    {"Kindle", "Start a fire or awaken a feeling.", "The project helped kindle my interest in coding."},
    {"Linger", "Stay longer than expected.", "The last guitar note seemed to linger."},
    {"Meticulous", "Very careful about small details.", "She was meticulous when editing the photograph."},
    {"Aspire", "Hope and work toward achieving something.", "I aspire to create my own game."}
};

int dailyWordIndex(int year, int month, int day)
{
    const int beforeMonth[12] = {0,31,59,90,120,151,181,212,243,273,304,334};
    long previousYear = year - 1;
    long ordinal = 365 * previousYear + previousYear / 4 - previousYear / 100
                 + previousYear / 400 + beforeMonth[month - 1] + day;
    bool leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    if (leap && month > 2) ++ordinal;
    return int(ordinal % (sizeof(dailyWords) / sizeof(dailyWords[0])));
}

void wordOfDayGame()
{
    time_t started = time(0);
    time_t now = started;
    tm* local = localtime(&now);
    system("cls");
    cout << "========== WORD OF THE DAY ==========\n\n";
    if (local != NULL) {
        int index = dailyWordIndex(local->tm_year + 1900, local->tm_mon + 1, local->tm_mday);
        char dateText[32];
        if (strftime(dateText, sizeof(dateText), "%B %d, %Y", local) > 0)
            cout << dateText << "\n\n";
        cout << "[" << dailyWords[index].word << "]\n\n";
        cout << "Meaning: " << dailyWords[index].meaning << "\n\n";
        cout << "Example: " << dailyWords[index].example << "\n\n";
        cout << "A new word each local calendar day.\n\n";
    }
    else cout << "Could not read the system date.\n\n";
    cout << "Press any key to return." << flush;
    petGetch();
    finishPetMenu(started);
}

struct TarotCard {
    const char* name;
    const char* upright;
    const char* reversed;
};

const TarotCard tarotCards[22] = {
    {"The Fool", "A fresh start. What small adventure could you try?", "Pause before a leap. What detail needs checking?"},
    {"The Magician", "Use your skills. What can you make with what you have?", "Refocus your effort. Which tool are you overlooking?"},
    {"The High Priestess", "Listen quietly. What feeling deserves your attention?", "Seek clarity. Which assumption could you question?"},
    {"The Empress", "Nurture something. What could grow with a little care?", "Make room for rest. Where have you been overextending?"},
    {"The Emperor", "Create structure. What simple routine would help?", "Loosen a rigid rule. Where would flexibility help?"},
    {"The Hierophant", "Learn from experience. Whose guidance could help?", "Think independently. Which tradition could you reconsider?"},
    {"The Lovers", "Choose by your values. What matters most to you?", "Check alignment. Are your choices matching your values?"},
    {"The Chariot", "Move with purpose. What is your next clear step?", "Slow down and steer. Are you pulling in two directions?"},
    {"Strength", "Try gentle courage. Where can patience beat force?", "Be kind to yourself. What would rebuild your confidence?"},
    {"The Hermit", "Take quiet time. What becomes clear when you pause?", "Reconnect. Who could you reach out to today?"},
    {"Wheel of Fortune", "Change is part of life. What can you adapt to?", "Focus on your choices. What is within your control?"},
    {"Justice", "Look fairly at the facts. What would be an honest choice?", "Check for bias. Whose perspective have you missed?"},
    {"The Hanged Man", "Try another viewpoint. What could waiting teach you?", "Notice what is stuck. Is there one step you can take?"},
    {"Death", "An ending can mean transition. What are you ready to let go?", "Change can be uncomfortable. What small shift feels possible?"},
    {"Temperance", "Find a balanced pace. What needs a little moderation?", "Rebalance your day. Where are you doing too much?"},
    {"The Devil", "Notice a limiting habit. What choice could give you freedom?", "Practice letting go. What unhelpful pattern can you interrupt?"},
    {"The Tower", "Question shaky foundations. What needs honest rebuilding?", "Address a small issue. What change have you been postponing?"},
    {"The Star", "Make room for hope. What small thing inspires you?", "Renew your energy. What helps you feel encouraged?"},
    {"The Moon", "Things may be unclear. What needs more information?", "Sort feelings from facts. What can you verify?"},
    {"The Sun", "Enjoy a bright moment. What can you appreciate today?", "Look for small joys. What good thing have you overlooked?"},
    {"Judgement", "Reflect and begin again. What lesson will you carry forward?", "Release harsh self-criticism. What would a fair review say?"},
    {"The World", "Acknowledge progress. What have you brought together?", "Finish one loose end. What would help you feel complete?"}
};

void tarotReadingGame()
{
    time_t started = time(0);
    while (true) {
        system("cls");
        cout << "========== SHADOW'S TAROT READING ==========\n\n";
        cout << "A playful prompt for reflection, not a prediction.\n\n";
        cout << "[D] Draw one card\n\n[B] Back\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        if (key != 'd' && key != 'D') continue;
        for (int frame = 0; frame < 8; ++frame) {
            cout << "\rShuffling " << (frame % 2 ? "[ ? ]  [ ? ]" : "  [ ? ][ ? ]") << flush;
            petSleep(150);
        }
        const TarotCard &card = tarotCards[rand() % 22];
        bool reversed = rand() % 2 != 0;
        system("cls");
        cout << "========== YOUR CARD ==========\n\n";
        cout << "[" << card.name << "]\n\n";
        cout << (reversed ? "Reversed" : "Upright") << "\n\n";
        cout << (reversed ? card.reversed : card.upright) << "\n\n";
        cout << "Press any key to continue." << flush;
        petGetch();
    }
    finishPetMenu(started);
}

void minigameMenu()
{
    time_t started = time(0);
    while (true) {
        system("cls");
        cout << "========== MINIGAMES ==========\n";
        cout << "Shop points: " << points << "\n\n";
        cout << "[W] Word of the Day\n\n";
        cout << "[1] Guess the Number - up to 20 points\n\n";
        cout << "[2] Rock Paper Scissors - win 50 points\n\n";
        cout << "[T] Tarot Card Reading\n\n";
        cout << "[3] AFK mode - 10 points every 1 minute\n\n";
        cout << "[4] Quick Draw - 10-100 points | ";
        int cooldown = quickDrawCooldownRemaining(time(0));
        if (cooldown == 0) cout << "Ready\n\n";
        else cout << "Ready in " << cooldown / 3600 << "h "
                  << (cooldown % 3600) / 60 << "m " << cooldown % 60 << "s\n\n";
        cout << "[5] Coin Flip - Yes / No\n\n";
        cout << "[6] Cylinder Roulette\n\n";
        cout << "[7] Snake - 10 points per apple\n\n";
        cout << "[8] Casino\n\n";
        cout << "[9] Fishing - catch fish for 10-50 points\n\n";
        cout << "[B] Back to Shadow\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        // Pause only the time spent in this menu, not child menus twice.
        finishPetMenu(started);
        if (key == '1') guessNumberGame();
        else if (key == '2') rockPaperScissorsGame();
        else if (key == '3') afkMode();
        else if (key == '4') quickDrawGame();
        else if (key == '5') coinFlipGame();
        else if (key == '6') cylinderGame();
        else if (key == '7') minigame();
        else if (key == '8') casino();
        else if (key == '9') fishingGame();
        else if (key == 'w' || key == 'W') wordOfDayGame();
        else if (key == 't' || key == 'T') tarotReadingGame();
        if (petDeathPending) return;
        started = time(0);
    }
    finishPetMenu(started);
}

void feed()
{
    time_t started = time(0);
    system("cls");
    while (true)
    {
        cout << "========== FEED SHADOW ==========\n";
        cout << "Kibble reduces hunger. Tuna/fancy feast also add time to the next hunger only.\n";
        cout << "Hunger: " << hunger << "/150 | Pet timer paused\n\n";
        for (int i = 0; i < 3; ++i)
        {
            cout << "[" << i + 1 << "] " << foodNames[i]
                 << " x" << foodStock[i] << " | -" << foodPower[i] << " hunger | "
                 << (cooldownRemaining(i, time(0)) == 0 ? "Ready" : "Not ready")
                 << "\n\n";
        }
        cout << "[B] Back | Buy more food with [S] from the main menu.\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        int item = key - '1';
        if (item < 0 || item >= 3) continue;
        if (foodStock[item] == 0)
        {
            cout << "You do not have that food!\n";
            continue;
        }
        if (cooldownRemaining(item, time(0)) > 0)
        {
            cout << "That food is cooling down. Try kibble or another ready food!\n";
            continue;
        }
        if (foodCooldown[item] > 0)
            foodReadyAt[item] = time(0) + foodCooldown[item];
        --foodStock[item];
        food = foodPower[item];
        int before = hunger;
        hunger -= food;
        // Preserve the current countdown; only premium food adds a bonus.
        hungerInterval += foodBonusHours[item] * 3600;
        if (hunger < 0) hunger = 0;
        cout << "Cat: \"NOM NOM NOM!\"\n";
        cout << foodNames[item] << " reduced hunger by " << before - hunger << ".\n";
        if (foodBonusHours[item] > 0)
            cout << "Added " << foodBonusHours[item]
                 << " hour(s) to the next hunger countdown only!\n";
        newCatQuote();
        petSleep(1200);
        break;
    }
    finishPetMenu(started);
}

void addTask()
{
    system("cls");

    if (taskCount >= 10)
    {
        cout << "Your to-do list is full!" << endl;

        cout << endl;
        cout << "Cat: \"That is a lot of work...\"" << endl;

        petSleep(1500);

        return;
    }

    cout << "==============================" << endl;
    cout << "          ADD TASK" << endl;
    cout << "==============================" << endl;

    cout << endl;

    cout << "Enter task: ";

    getline(cin, tasks[taskCount]);
    collectTax(time(0));

    if (tasks[taskCount].empty())
    {
        cout << endl;

        cout << "Task cannot be empty!" << endl;

        cout << endl;

        cout << "Cat: \"You have to type something, owner.\"" << endl;

        petSleep(1500);

        return;
    }

    taskCount++;

    cout << endl;

    cout << "Task added!" << endl;

    cout << endl;

    cout << "Cat: \"Now actually DO IT.\"" << endl;

    petSleep(1200);
}

void deleteTask()
{
    system("cls");

    if (taskCount == 0)
    {
        cout << "There are no tasks!" << endl;

        cout << endl;

        cout << "Cat: \"You have achieved nothing.\"" << endl;

        petSleep(1500);

        return;
    }

    cout << "==============================" << endl;
    cout << "        DELETE TASK" << endl;
    cout << "==============================" << endl;

    cout << endl;

    for (int i = 0; i < taskCount; i++)
    {
        cout << "[" << i + 1 << "] "
             << tasks[i] << endl;
    }

    int number;

    cout << endl;

    cout << "Task number: ";

    cin >> number;

    cin.ignore(1000, '\n');
    collectTax(time(0));

    if (number < 1 || number > taskCount)
    {
        cout << endl;

        cout << "Invalid task!" << endl;

        cout << endl;

        cout << "Cat: \"Can you count, owner?\"" << endl;

        petSleep(1500);

        return;
    }

    for (int i = number - 1; i < taskCount - 1; i++)
    {
        tasks[i] = tasks[i + 1];
    }

    taskCount--;

    cout << endl;

    cout << "Task deleted!" << endl;

    cout << endl;

    cout << "Cat: \"Good job, owner.\"" << endl;

    petSleep(1200);
}

// Small bounded JSON reader for Ollama responses (C++98, no extra downloads).
struct OllamaJson {
    char type;
    string text;
    vector<OllamaJson> items;
    vector<string> keys;
    OllamaJson() : type('n') {}
    const OllamaJson* get(const string &key) const {
        for (size_t i=0;i<keys.size();++i) if(keys[i]==key) return &items[i];
        return NULL;
    }
};

class OllamaJsonReader {
    const string &source;
    size_t pos;
    void whitespace() { while(pos<source.size() && (source[pos]==' ' || source[pos]=='\n' || source[pos]=='\r' || source[pos]=='\t')) ++pos; }
    bool take(char c) { whitespace(); if(pos<source.size() && source[pos]==c) { ++pos; return true; } return false; }
    bool hex4(unsigned long &value) {
        value=0;
        for(int i=0;i<4;++i) {
            if(pos>=source.size()) return false;
            char c=source[pos++]; int digit=c>='0'&&c<='9'?c-'0':c>='a'&&c<='f'?c-'a'+10:c>='A'&&c<='F'?c-'A'+10:-1;
            if(digit<0) return false;
            value=value*16+digit;
        }
        return true;
    }
    void utf8(string &out,unsigned long c) {
        if(c<128) out+=char(c);
        else if(c<2048) { out+=char(192|(c>>6)); out+=char(128|(c&63)); }
        else if(c<65536) { out+=char(224|(c>>12)); out+=char(128|((c>>6)&63)); out+=char(128|(c&63)); }
        else { out+=char(240|(c>>18)); out+=char(128|((c>>12)&63)); out+=char(128|((c>>6)&63)); out+=char(128|(c&63)); }
    }
    bool quoted(string &out) {
        if(!take('"')) return false;
        out.clear();
        while(pos<source.size()) {
            unsigned char c=source[pos++];
            if(c=='"') return true;
            if(c<32) return false;
            if(c!='\\') { out+=char(c); continue; }
            if(pos>=source.size()) return false;
            c=source[pos++];
            if(c=='"'||c=='\\'||c=='/') out+=char(c);
            else if(c=='n') out+='\n'; else if(c=='r') out+='\r'; else if(c=='t') out+='\t';
            else if(c=='b') out+='\b'; else if(c=='f') out+='\f';
            else if(c=='u') {
                unsigned long code;
                if(!hex4(code)) return false;
                if(code>=0xD800 && code<=0xDBFF) {
                    if(pos+2>source.size() || source[pos++]!='\\' || source[pos++]!='u') return false;
                    unsigned long low;
                    if(!hex4(low) || low<0xDC00 || low>0xDFFF) return false;
                    code=0x10000+(code-0xD800)*1024+low-0xDC00;
                }
                else if(code>=0xDC00 && code<=0xDFFF) return false;
                utf8(out,code);
            }
            else return false;
        }
        return false;
    }
    bool value(OllamaJson &out,int depth) {
        if(depth>48) return false;
        whitespace(); if(pos>=source.size()) return false;
        char c=source[pos];
        if(c=='"') { out.type='s'; return quoted(out.text); }
        if(c=='{' || c=='[') {
            ++pos; out.type=c;
            char close=c=='{'?'}':']';
            if(take(close)) return true;
            do {
                string key;
                if(c=='{' && (!quoted(key) || !take(':'))) return false;
                OllamaJson child;
                if(!value(child,depth+1)) return false;
                if(c=='{') out.keys.push_back(key);
                out.items.push_back(child);
                if(take(close)) return true;
            } while(take(','));
            return false;
        }
        const char* literals[3]={"true","false","null"};
        for(int i=0;i<3;++i) {
            size_t length=string(literals[i]).size();
            if(source.compare(pos,length,literals[i])==0) { pos+=length; out.type='l'; out.text=literals[i]; return true; }
        }
        size_t start=pos;
        if(source[pos]=='-') ++pos;
        if(pos>=source.size()) return false;
        if(source[pos]=='0') ++pos;
        else {
            if(source[pos]<'1'||source[pos]>'9') return false;
            while(pos<source.size() && source[pos]>='0' && source[pos]<='9') ++pos;
        }
        if(pos<source.size() && source[pos]=='.') {
            ++pos; size_t digits=pos;
            while(pos<source.size() && source[pos]>='0' && source[pos]<='9') ++pos;
            if(pos==digits) return false;
        }
        if(pos<source.size() && (source[pos]=='e'||source[pos]=='E')) {
            ++pos;
            if(pos<source.size() && (source[pos]=='+'||source[pos]=='-')) ++pos;
            size_t digits=pos;
            while(pos<source.size() && source[pos]>='0' && source[pos]<='9') ++pos;
            if(pos==digits) return false;
        }
        out.type='d'; out.text=source.substr(start,pos-start); return true;
    }
public:
    OllamaJsonReader(const string &input) : source(input),pos(0) {}
    bool parse(OllamaJson &out) { if(!value(out,0)) return false; whitespace(); return pos==source.size(); }
};

string ollamaJsonQuote(const string &input)
{
    const char* hex="0123456789abcdef";
    string out="\"";
    for(size_t i=0;i<input.size();++i) {
        unsigned char c=input[i];
        if(c=='"'||c=='\\') { out+='\\'; out+=char(c); }
        else if(c<32) { out+="\\u00"; out+=hex[c>>4]; out+=hex[c&15]; }
        else out+=char(c);
    }
    return out+'"';
}

// Remove terminal control characters from model output and model names.
string ollamaDisplayText(const string &input)
{
    string out;
    for(size_t i=0;i<input.size();++i) {
        unsigned char c=input[i];
        if(c>=32 || c=='\n' || c=='\t') out+=char(c);
    }
    return out;
}

struct OllamaRequest {
    wstring route;
    string body, response, error;
    DWORD status;
    OllamaRequest() : status(0) {}
};

DWORD WINAPI ollamaHttpWorker(LPVOID parameter)
{
    OllamaRequest &job=*static_cast<OllamaRequest*>(parameter);
    HINTERNET session=WinHttpOpen(L"Termigotchi/1.0",WINHTTP_ACCESS_TYPE_NO_PROXY,NULL,NULL,0);
    HINTERNET connection=NULL,request=NULL;
    if(session) {
        WinHttpSetTimeouts(session,5000,5000,30000,120000);
        connection=WinHttpConnect(session,L"127.0.0.1",11434,0);
    }
    if(connection) request=WinHttpOpenRequest(connection,job.body.empty()?L"GET":L"POST",job.route.c_str(),NULL,NULL,NULL,0);
    bool ok=false;
    if(request) {
        LPVOID data=job.body.empty()?NULL:static_cast<LPVOID>(&job.body[0]);
        ok=WinHttpSendRequest(request,L"Content-Type: application/json\r\n",DWORD(-1),data,DWORD(job.body.size()),DWORD(job.body.size()),0)!=0;
        if(ok) ok=WinHttpReceiveResponse(request,NULL)!=0;
        if(ok) {
            DWORD size=sizeof(job.status);
            ok=WinHttpQueryHeaders(request,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,NULL,&job.status,&size,NULL)!=0;
        }
        while(ok) {
            char buffer[4096]; DWORD received=0;
            if(!WinHttpReadData(request,buffer,sizeof(buffer),&received)) { ok=false; break; }
            if(received==0) break;
            if(job.response.size()+received>2*1024*1024) {
                job.error="Ollama response exceeded the 2 MB limit."; ok=false; break;
            }
            job.response.append(buffer,received);
        }
    }
    if(!ok && job.error.empty()) {
        ostringstream message;
        message << "Cannot reach Ollama or request timed out (Windows error " << GetLastError()
                << "). Open Ollama, or run ollama serve, then refresh.";
        job.error=message.str();
    }
    if(request) WinHttpCloseHandle(request);
    if(connection) WinHttpCloseHandle(connection);
    if(session) WinHttpCloseHandle(session);
    return 0;
}

bool ollamaRequest(const wchar_t* route,const string &body,OllamaJson &result,string &error)
{
    OllamaRequest job; job.route=route; job.body=body;
    HANDLE worker=CreateThread(NULL,0,ollamaHttpWorker,&job,0,NULL);
    if(!worker) { error="Could not start the Ollama request."; return false; }
    // Keep music and taxes alive while the local model loads or generates text.
    while(WaitForSingleObject(worker,0)==WAIT_TIMEOUT) petSleep(30);
    CloseHandle(worker);
    if(!job.error.empty()) { error=job.error; return false; }
    if(!OllamaJsonReader(job.response).parse(result)) { error="Ollama returned an invalid JSON response."; return false; }
    const OllamaJson* apiError=result.get("error");
    if(apiError && apiError->type=='s') { error=ollamaDisplayText(apiError->text); return false; }
    if(job.status!=200) {
        ostringstream message; message << "Ollama returned HTTP " << job.status << ".";
        error=message.str(); return false;
    }
    return true;
}

string selectedOllamaModel;
vector<string> installedOllamaModels;

string readOllamaLine()
{
    string input;
    while(true) {
        int key=petGetch();
        if(key==0 || key==224) { petGetch(); continue; }
        if(key=='\r'||key=='\n') { cout << "\n"; return input; }
        if(key==8) {
            if(!input.empty()) { input.erase(input.size()-1); cout << "\b \b" << flush; }
        }
        else if(key>=32 && key<=126 && input.size()<2000) { input+=char(key); cout << char(key) << flush; }
    }
}

bool refreshOllamaModels(string &error)
{
    OllamaJson root;
    if(!ollamaRequest(L"/api/tags","",root,error)) return false;
    const OllamaJson* models=root.get("models");
    if(!models || models->type!='[') { error="Ollama did not return a model list."; return false; }
    vector<string> names;
    for(size_t i=0;i<models->items.size();++i) {
        const OllamaJson* name=models->items[i].get("name");
        if(name && name->type=='s' && !name->text.empty()) names.push_back(name->text);
    }
    installedOllamaModels=names;
    if(find(names.begin(),names.end(),selectedOllamaModel)==names.end()) selectedOllamaModel.clear();
    return true;
}

void ollamaChat()
{
    vector<string> history;
    system("cls");
    cout << "========== CHAT WITH SHADOW ==========\n\n";
    petFace();
    cout << "\n";
    cout << "Model: " << ollamaDisplayText(selectedOllamaModel) << "\n";
    cout << "Type /back to return. Chat memory lasts for this visit.\n";
    cout << "Hunger and tax timers paused. First response may take a while.\n\n";
    while(true) {
        cout << "You: " << flush;
        string prompt=readOllamaLine();
        if(prompt=="/back") break;
        if(prompt.empty()) continue;
        system("cls");
        cout << "========== CHAT WITH SHADOW ==========\n\n";
        petFace();
        cout << "\nModel: " << ollamaDisplayText(selectedOllamaModel) << "\n";
        cout << "Type /back to return.\n\n";
        cout << "You: " << prompt << "\n\n";
        string messages="{\"role\":\"system\",\"content\":\"You are Shadow, a friendly virtual cat inside Termigotchi. Call the user owner. Keep replies short and helpful. You can chat but cannot change game state or run commands.\"}";
        for(size_t i=0;i<history.size();++i) messages+=","+history[i];
        string user="{\"role\":\"user\",\"content\":"+ollamaJsonQuote(prompt)+"}";
        messages+=","+user;
        string body="{\"model\":"+ollamaJsonQuote(selectedOllamaModel)+",\"messages\":["+messages+"],\"stream\":false,\"options\":{\"num_predict\":256}}";
        cout << "Shadow is thinking..." << flush;
        OllamaJson root; string error;
        if(!ollamaRequest(L"/api/chat",body,root,error)) { cout << "\n" << error << "\n\n"; continue; }
        const OllamaJson* message=root.get("message");
        const OllamaJson* content=message?message->get("content"):NULL;
        if(!content || content->type!='s' || content->text.empty()) {
            cout << "\nNo text reply. Try a chat-capable model or a shorter question.\n\n";
            continue;
        }
        cout << "\n\nShadow: " << ollamaDisplayText(content->text) << "\n\n";
        history.push_back(user);
        history.push_back("{\"role\":\"assistant\",\"content\":"+ollamaJsonQuote(content->text)+"}");
        if(history.size()>12) history.erase(history.begin(),history.begin()+2);
    }
}

class AITimerPause
{
    time_t started;
    bool active;
public:
    AITimerPause(time_t now = time(0)) : started(now), active(true)
    {
        collectTax(now);
        aiTimersPaused = true;
    }
    void resume(time_t now)
    {
        if (!active) return;
        time_t duration = now > started ? now - started : 0;
        nextTaxAt += duration;
        lastHunger += duration;
        lastQuote += duration;
        aiTimersPaused = false;
        active = false;
    }
    ~AITimerPause() { resume(time(0)); }
private:
    AITimerPause(const AITimerPause&);
    AITimerPause& operator=(const AITimerPause&);
};

void ollamaMenu()
{
    AITimerPause pauseTimers;
    string status;
    cout << "\nLooking for local Ollama models..." << flush;
    refreshOllamaModels(status);
    while(true) {
        system("cls");
        cout << "========== SHADOW'S LOCAL AI ==========\n\n";
        petFace();
        cout << "\nHunger and tax timers paused.\n\n";
        cout << "Ollama: 127.0.0.1:11434\n\n";
        cout << "Selected: " << (selectedOllamaModel.empty()?"None":ollamaDisplayText(selectedOllamaModel)) << "\n\n";
        if(!status.empty()) cout << status << "\n\n";
        for(size_t i=0;i<installedOllamaModels.size();++i)
            cout << "[" << i+1 << "] " << ollamaDisplayText(installedOllamaModels[i]) << "\n\n";
        if(installedOllamaModels.empty()) cout << "No models listed. Try: ollama pull qwen2.5-coder:3b\n\n";
        cout << "Enter a model number to select it.\n[R] Refresh models\n[T] Talk to Shadow\n[B] Back\n\nChoice: " << flush;
        string input=readOllamaLine();
        if(input=="b"||input=="B") break;
        if(input=="r"||input=="R") { status.clear(); cout << "Refreshing..." << flush; refreshOllamaModels(status); continue; }
        if(input=="t"||input=="T") {
            if(selectedOllamaModel.empty()) status="Select a model first.";
            else { ollamaChat(); status.clear(); }
            continue;
        }
        istringstream choice(input); int number; char extra;
        if((choice>>number) && !(choice>>extra) && number>=1 && number<=int(installedOllamaModels.size())) {
            selectedOllamaModel=installedOllamaModels[number-1];
            status="Model selected. Press T then ENTER to chat.";
        }
        else status="Enter a listed model number, R, T, or B.";
    }
}

struct BudgetState {
    double goal;
    double balance;
    vector<pair<string, double> > items;
    BudgetState() : goal(0.0), balance(0.0) {}
};
BudgetState budgetState;

bool parseBudgetAmount(const string &line, bool allowNegative, double &amount)
{
    istringstream input(line);
    char extra;
    double parsed;
    if (!(input >> parsed) || (input >> extra)) return false;
    double lower = allowNegative ? -1000000000.0 : 0.0;
    if (!(parsed >= lower && parsed <= 1000000000.0)) return false;
    amount = parsed;
    return true;
}

bool applyBudgetChange(BudgetState &state, double amount)
{
    if (!(amount >= -1000000000.0 && amount <= 1000000000.0)) return false;
    double updated = state.balance + amount;
    if (!(updated >= 0.0 && updated <= 1000000000.0)) return false;
    state.balance = updated;
    return true;
}

bool readBudgetAmount(const string &prompt, bool allowNegative, double &amount)
{
    while (true) {
        cout << prompt << flush;
        string input = readOllamaLine();
        if (input == "b" || input == "B") return false;
        if (parseBudgetAmount(input, allowNegative, amount)) return true;
        cout << (allowNegative ? "Enter a number from -1,000,000,000 to 1,000,000,000.\n"
                               : "Enter a number from 0 to 1,000,000,000.\n");
        cout << "Or type B to cancel.\n\n";
    }
}

void budgetPause()
{
    cout << "\nPress ENTER to continue..." << flush;
    while (true) {
        int key = petGetch();
        if (key == '\r' || key == '\n') break;
    }
}

void displayBudgetList()
{
    double total = 0.0;
    cout << "---------- TO BUY ----------\n\n";
    if (budgetState.items.empty()) cout << "Your list is empty.\n\n";
    for (size_t i = 0; i < budgetState.items.size(); ++i) {
        cout << i + 1 << ". " << budgetState.items[i].first
             << " - PHP " << budgetState.items[i].second << "\n\n";
        total += budgetState.items[i].second;
    }
    cout << "----------------------------\n";
    cout << "Total cost: PHP " << total << "\n";
}

class BudgetDisplayGuard
{
    ios::fmtflags flags;
    streamsize precision;
public:
    BudgetDisplayGuard() : flags(cout.flags()), precision(cout.precision())
    {
        cout << fixed << setprecision(2);
    }
    ~BudgetDisplayGuard() { cout.flags(flags); cout.precision(precision); }
};

void budgetApp()
{
    time_t started = time(0);
    BudgetDisplayGuard formatting;
    while (true) {
        system("cls");
        double missing = budgetState.goal - budgetState.balance;
        if (missing < 0.0) missing = 0.0;
        cout << "========== BUDGET APP ==========\n\n";
        cout << "Goal balance:  PHP " << budgetState.goal << "\n";
        cout << "Total balance: PHP " << budgetState.balance << "\n";
        cout << "Missing:       PHP " << missing << "\n\n";
        displayBudgetList();
        cout << "\n1. Set goal balance\n\n";
        cout << "2. Add or subtract savings\n\n";
        cout << "3. View 'to buy' list and total\n\n";
        cout << "4. Add item to list\n\n";
        cout << "5. Remove item from list\n\n";
        cout << "6. Back to Shadow\n\n";
        cout << "Saved for this running session only.\n";
        cout << "Enter choice: " << flush;
        string line = readOllamaLine();
        istringstream input(line);
        int choice = 0; char extra;
        if (!(input >> choice) || (input >> extra)) choice = 0;
        if (choice == 6) break;
        system("cls");
        switch (choice) {
            case 1: {
                double goal;
                if (readBudgetAmount("Savings goal (B to cancel): PHP ", false, goal)) {
                    budgetState.goal = goal;
                    cout << "Goal updated!\n";
                }
                break;
            }
            case 2: {
                cout << "Current savings: PHP " << budgetState.balance << "\n\n";
                double amount;
                if (readBudgetAmount("Amount (+ add, - subtract; B cancels): PHP ", true, amount)) {
                    if (applyBudgetChange(budgetState, amount))
                        cout << "Savings updated! Balance: PHP " << budgetState.balance << "\n";
                    else cout << "Balance must stay between PHP 0 and PHP 1,000,000,000.\n";
                }
                break;
            }
            case 3:
                displayBudgetList();
                break;
            case 4: {
                cout << "Item name: " << flush;
                string name = readOllamaLine();
                if (name.find_first_not_of(" \t\r\n") == string::npos) {
                    cout << "Item name cannot be empty.\n";
                    break;
                }
                double price;
                if (readBudgetAmount("Item price (B to cancel): PHP ", false, price)) {
                    budgetState.items.push_back(make_pair(name, price));
                    cout << "Item added!\n";
                }
                break;
            }
            case 5: {
                if (budgetState.items.empty()) { cout << "Nothing to remove.\n"; break; }
                displayBudgetList();
                cout << "\nItem number to remove (0 cancels): " << flush;
                string selection = readOllamaLine();
                istringstream numberInput(selection);
                int number; char trailing;
                if (!(numberInput >> number) || (numberInput >> trailing))
                    cout << "Invalid item number.\n";
                else if (number == 0) cout << "Removal cancelled.\n";
                else if (number < 1 || size_t(number) > budgetState.items.size())
                    cout << "That item number does not exist.\n";
                else {
                    cout << "Removed: " << budgetState.items[number - 1].first << "\n";
                    budgetState.items.erase(budgetState.items.begin() + number - 1);
                }
                break;
            }
            default:
                cout << "Choose a number from 1 to 6.\n";
        }
        budgetPause();
    }
    finishPetMenu(started);
}

int main()
{
    SetConsoleTitleA("termigotchi");
    srand(time(0));
    collectTax(time(0));
    atexit(shutdownMusic);

    lastHunger = time(0);
    lastQuote = time(0);

    time_t lastScreenUpdate = time(0);

    newCatQuote();

    screen();

    while (true)
    {
        collectTax(time(0));
        if (petDeathPending || updatePetTime(time(0)))
        {
                petDeathPending = false;
                hunger = 150;

                system("cls");

                cout << endl;

                cout << "       /\\_/\\" << endl;
                cout << "      ( T.T )" << endl;
                cout << "       > ^ <" << endl;

                cout << endl;

                cout << "Cat: \"Owner...?\"" << endl;

                petSleep(1500);

                cout << endl;

                cout << "Cat: \"I'm really hungry...\"" << endl;

                petSleep(2000);

                cout << endl;

                cout << "Cat: \"You didn't forget about me... right?\"" << endl;

                petSleep(2500);

                system("cls");

                cout << endl;

                cout << "       /\\_/\\" << endl;
                cout << "      ( -.- )" << endl;
                cout << "       > ^ <" << endl;

                cout << endl;

                cout << "Cat: \"I think I'll sleep for a little bit...\"" << endl;

                petSleep(3000);

                system("cls");

                cout << endl;

                cout << "       /\\_/\\" << endl;
                cout << "      ( x.x )" << endl;
                cout << "       > ^ <" << endl;

                cout << endl;

                cout << "==================================" << endl;
                cout << "          YOUR PET DIED" << endl;
                cout << "==================================" << endl;

                cout << endl;

                cout << "Hunger: 150/150" << endl;

                cout << endl;

                cout << "Cat: \"...\"" << endl;

                cout << endl;
                cout << "[R] Reset pet" << endl;
                cout << "[Q] Quit" << endl;
                cout << endl;
                cout << "Your tasks, points, and food are safe!" << endl;

                // Wait for a choice. Do not reset tasks or taskCount.
                while (true)
                {
                    char choice = petGetch();
                    if (choice == 'q' || choice == 'Q')
                    {
                        return 0;
                    }
                    if (choice == 'r' || choice == 'R')
                    {
                        sleeping = false;
                        sleepDeadline = 0;
                        hunger = 0;
                        hungerInterval = HUNGER_INTERVAL;
                        lastHunger = time(0);
                        lastQuote = time(0);
                        lastScreenUpdate = time(0);
                        newCatQuote();

                        system("cls");
                        cout << "       /\\_/\\" << endl;
                        cout << "      ( ^.^ )" << endl;
                        cout << "       > ^ <" << endl;
                        cout << endl;
                        cout << "Cat: \"I have returned, owner... FEED ME THIS TIME.\"" << endl;
                        cout << "Your tasks, points, and food are still here!" << endl;
                        petSleep(2000);
                        break;
                    }
                }
            screen();
        }
        if (_kbhit())
        {
            chose = petGetch();

           
            if (sleeping && chose != 'p' && chose != 'P'
                       && chose != 'q' && chose != 'Q')
            {
                continue;
            }

            switch (chose)
            {
                case 'p':
                case 'P':
                    toggleSleep(time(0));
                    newCatQuote();
                    screen();
                    break;

                case 'b':
                case 'B':
                    budgetApp();
                    screen();
                    break;
                case 'c':
                case 'C':
                    ollamaMenu();
                    screen();
                    break;
                case 'u':
                case 'U':
                    musicPlayer();
                    screen();
                    break;
                case 's':
                case 'S':
                    shop();
                    screen();
                    break;
                case 'm':
                case 'M':
                    minigameMenu();
                    if (petDeathPending) continue;
                    screen();
                    break;
                case 'f':
                case 'F':

                    feed();
                    screen();

                    break;

                case 'a':
                case 'A':

                    addTask();
                    screen();

                    break;

                case 'd':
                case 'D':

                    deleteTask();
                    screen();

                    break;

                case 'q':
                case 'Q':

                    system("cls");

                    cout << endl;

                    cout << "       /\\_/\\" << endl;
                    cout << "      ( ^.^ )" << endl;
                    cout << "       > ^ <" << endl;

                    cout << endl;

                    cout << "Cat: \"You're leaving, owner...?\"" << endl;

                    petSleep(1000);

                    cout << endl;

                    cout << "Cat: \"Okay... I'll wait for you.\"" << endl;

                    petSleep(1500);

                    return 0;
            }
        }

        if (!sleeping && time(0) - lastQuote >= 10)
        {
            newCatQuote();

            lastQuote = time(0);

            screen();
        }

        if (time(0) - lastScreenUpdate >= 1)
        {
            lastScreenUpdate = time(0);

            screen();
        }

        petSleep(100);
    }

    return 0;
}
