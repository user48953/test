Last Z Simulator (version {version})
==============================================

A companion app for Last Z: Survival Shooter: Research Lab, Auto plan, Tank and
Heroes. Nothing to install. Runs on Windows 10 and 11 (32-bit or 64-bit).

Start it
--------
1. Right-click the .zip file and choose "Extract All...". Don't run the program
   from inside the .zip: Windows would put it in a temporary folder and your
   data could be lost.
2. Keep this LastZSimulator folder somewhere you can write to, such as
   Documents or Desktop (not Program Files).
3. Double-click LastZSimulator.exe. The app opens in a window of its own.
   Close the window to quit. Starting it again while it's open brings the
   window to the front.

The window uses Microsoft Edge WebView2, which comes with Windows 11 and
up-to-date Windows 10. If a computer doesn't have it, the app opens in your web
browser instead, with a small window that says how to install WebView2 (free,
from Microsoft): https://go.microsoft.com/fwlink/p/?LinkId=2124703
To use the browser anyway, start the program with the -browser option (for
example from a shortcut: LastZSimulator.exe -browser).

Windows may say "Windows protected your PC" because the program isn't
code-signed. If you trust where you got it, click "More info" and then
"Run anyway". On a work or school computer, check with IT before running
software they haven't approved.

Your data
---------
Everything you enter is saved after each change to LastZSimulator-data.json,
in this folder. Each start also keeps the previous state in
LastZSimulator-data.backup.json. To back up or move your data, copy the
whole folder.

Accounts with a password are encrypted in the file with that password (and can
be opened with their secret question). Accounts without a password are saved as
plain text: anyone who has the file can read them.

The window keeps a web cache (no game data or passwords) in
%LOCALAPPDATA%\Last Z Simulator. It's safe to delete when the app is closed.

Links to the community sites open in your web browser.

Game data updates
-----------------
"Check for game data updates" at the top of the app downloads the Last Z
community sites' pages and lists what changed. If you choose "Use the new
numbers", they're kept in a LastZSimulator-updates folder here. Delete that
folder (or use the button in the app) to go back to the numbers the program
came with.

The numbers come from community sites (lastz.fandom.com, ztools.co.uk,
gamides.com, lastz.gg and wild-hoggs.com), not from the game's makers.
Not affiliated with the makers of Last Z or with those sites.

THIRD-PARTY-NOTICES.txt lists the licenses of the software the program
includes.
