{pkgs}: {
  deps = [
    pkgs.powershell
    pkgs.libreoffice
    pkgs.tailscale
    pkgs.poppler-utils
    (pkgs.tesseract.override { enableLanguages = [ "eng" "osd" ]; })
  ];
}
