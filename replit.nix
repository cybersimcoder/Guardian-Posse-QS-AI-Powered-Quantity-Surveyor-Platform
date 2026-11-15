{pkgs}: {
  deps = [
    pkgs.postgresql_15
    pkgs.tailscale
    pkgs.poppler-utils
    (pkgs.tesseract.override { enableLanguages = [ "eng" "osd" ]; })
    pkgs.libreoffice
    pkgs.chromium
  ];
}
