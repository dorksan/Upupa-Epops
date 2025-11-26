#!/bin/bash
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="$PROJECT_DIR/build"
LINUX_DIR="$BUILD_DIR/bin"
mkdir -p "$LINUX_DIR"
mkdir -p "$LINUX_DIR/back"
mkdir -p "$LINUX_DIR/python"


echo "=== Post-build: Preparing backend ==="
echo "=== Post-build: Copy backend"
cp -r "$PROJECT_DIR/../back/"*.py "$LINUX_DIR/back/" 2>/dev/null
cp -r "$PROJECT_DIR/../back/"*.pth "$LINUX_DIR/back/" 2>/dev/null
echo "=== Post-build: Copy python"
cp -r "$PROJECT_DIR/python/"* "$LINUX_DIR/python/" 2>/dev/null
cp -r "$PROJECT_DIR/python/"* "$LINUX_DIR/python/" 2>/dev/null

echo "=== Post-build: Generating .desktop file ==="




echo "✓ Desktop file created: $LINUX_DIR/Upupa Epops.desktop"

# Создаём install.sh
cat > "$LINUX_DIR/install.sh" << 'INSTALLEOF'
#!/bin/bash
set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo -e "${BLUE}Installing Upupa Epops for current user...${NC}"

mkdir -p ~/.local/share/applications
mkdir -p ~/.local/share/icons/hicolor/512x512/apps

cp "$SCRIPT_DIR/Upupa Epops.desktop" ~/.local/share/applications/
cp "$SCRIPT_DIR/../appicon.png" "~/.local/share/icons/hicolor/512x512/apps/Upupa Epops.png"

update-desktop-database ~/.local/share/applications/ 2>/dev/null || true
gtk-update-icon-cache ~/.local/share/icons/hicolor/ 2>/dev/null || true

echo -e "${GREEN}✓ Installation completed!${NC}"
echo -e "${YELLOW}You can now launch the application from your application menu${NC}"
echo -e "${YELLOW}or run: gtk-launch desktop${NC}"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_DIR="$PROJECT_DIR/build"
LINUX_DIR="$BUILD_DIR/bin"
cat > "$LINUX_DIR/Upupa Epops.desktop" << EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Upupa Epops
GenericName=Upupa Epops Application
Comment=Upupa Epops desktop application
Exec="$BUILD_DIR/bin/Upupa Epops"
Icon=$BUILD_DIR/appicon.png
Terminal=false
Categories=Utility;Application;
StartupNotify=true
"StartupWMClass=Upupa Epops"
EOF

INSTALLEOF

chmod +x "$LINUX_DIR/install.sh"
echo "✓ Install script created: $LINUX_DIR/install.sh"

# Создаём uninstall.sh
cat > "$LINUX_DIR/uninstall.sh" << 'UNINSTALLEOF'
#!/bin/bash
set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}Uninstalling Upupa Epops...${NC}"

# Удаляем файлы
rm -f "~/.local/share/applications/Upupa Epops.desktop"
rm -f :~/.local/share/icons/hicolor/512x512/apps/Upupa Epops.png"

# Обновляем кэши
update-desktop-database ~/.local/share/applications/ 2>/dev/null || true
gtk-update-icon-cache ~/.local/share/icons/hicolor/ 2>/dev/null || true

echo -e "${GREEN}✓ Uninstall completed!${NC}"
UNINSTALLEOF

chmod +x "$LINUX_DIR/uninstall.sh"
echo "✓ Uninstall script created: $LINUX_DIR/uninstall.sh"

echo ""
echo "=== Build completed ==="
echo "Binary:        $BUILD_DIR/bin/Upupa Epops"
echo "Install:       cd build/linux && ./install.sh"
echo "Uninstall:     cd build/linux && ./uninstall.sh"
echo ""