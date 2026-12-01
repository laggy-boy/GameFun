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
#include <algorithm>
#include <objbase.h>
#include <oleauto.h>

using namespace std;

void petSleep(unsigned long duration);
int petGetch();


int food;
int points = 0;
const int TAX_INTERVAL = 2 * 60 * 60;
time_t nextTaxAt = 0;
time_t lastTaxAt = 0;

bool collectTax(time_t now)
{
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

const int HUNGER_INTERVAL = 60 * 60; // Default: one hour.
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
            hungerInterval = HUNGER_INTERVAL;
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

    showTasks();

    cout << endl;

    if (!sleeping)
    {
    cout << "[F] Feed pet" << endl;
    cout << "[S] Cat food shop" << endl;
    cout << "[M] Minigames" << endl;
    cout << "[U] Music player" << endl;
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

void quickDrawGame()
{
    time_t started = time(0);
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
    cout << "Shooting early loses.\n";
    cout << "Pet timer paused | [B] Back\n\n";
    cout << "Press any key to get ready..." << flush;
    char ready = petGetch();
    if (ready == 'b' || ready == 'B') { finishPetMenu(started); return; }
    while (_kbhit()) _getch();
    cout << "\n\nShadow reaches for his hat... WAIT...\n" << flush;
    unsigned long delay = 2000 + rand() % 3001;
    DWORD waitingStarted = GetTickCount();
    bool early = false;
    while (DWORD(GetTickCount() - waitingStarted) < delay) {
        if (_kbhit()) {
            char key = _getch();
            if (key == 'b' || key == 'B') { finishPetMenu(started); return; }
            if (key == ' ') { early = true; break; }
        }
        petSleep(5);
    }
    // Inputs buffered before the cue still count as early shots.
    while (!early && _kbhit()) {
        char key = _getch();
        if (key == 'b' || key == 'B') { finishPetMenu(started); return; }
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
                if (key == 'b' || key == 'B') { finishPetMenu(started); return; }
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
    finishPetMenu(started);
}

void minigameMenu()
{
    time_t started = time(0);
    while (true) {
        system("cls");
        cout << "========== MINIGAMES ==========\n";
        cout << "Shop points: " << points << "\n\n";
        cout << "[1] Snake - 10 points per apple\n\n";
        cout << "[2] AFK mode - 10 points every 1 minute\n\n";
        cout << "[3] Guess the Number - up to 20 points\n\n";
        cout << "[4] Rock Paper Scissors - win 50 points\n\n";
        cout << "[5] Casino\n\n";
        cout << "[6] Quick Draw - random speed, 10-100 points\n\n";
        cout << "[B] Back to Shadow\n";
        char key = petGetch();
        if (key == 'b' || key == 'B') break;
        // Pause only the time spent in this menu, not child menus twice.
        finishPetMenu(started);
        if (key == '1') minigame();
        else if (key == '2') afkMode();
        else if (key == '3') guessNumberGame();
        else if (key == '4') rockPaperScissorsGame();
        else if (key == '5') casino();
        else if (key == '6') quickDrawGame();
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

int main()
{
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
