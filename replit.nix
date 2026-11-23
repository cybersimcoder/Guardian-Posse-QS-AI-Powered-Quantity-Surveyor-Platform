{pkgs}: {
  deps = [
    pkgs.libreoffice
    pkgs.tailscale
    pkgs.poppler-utils
    (pkgs.tesseract.override { enableLanguages = [ "eng" "osd" ]; })
  ];
}
