{pkgs}: {
  deps = [
    (pkgs.tesseract.override { enableLanguages = [ "eng" "osd" ]; })
    pkgs.libreoffice
    pkgs.chromium
  ];
}
