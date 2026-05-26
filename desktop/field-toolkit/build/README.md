# Build resources

Drop these files here before the first release build:

- `icon.ico` — Windows app icon (256x256, multi-resolution preferred)
- `icon.png` — Linux app icon (512x512 PNG)
- `installerIcon.ico` — NSIS installer icon (optional)
- `uninstallerIcon.ico` — NSIS uninstaller icon (optional)

If absent, electron-builder will fall back to its defaults and the
build will succeed but the .exe will use generic Electron iconography.
