Unicode true

!include "MUI2.nsh"
!include "x64.nsh"

!define APP_NAME "知学堂桌面端"
!define APP_EXE "知学堂桌面端.exe"
!define APP_VERSION "0.6.34"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\ZhixuetangDesktop"
!ifndef PAYLOAD
  !define PAYLOAD "dist"
!endif
!ifndef OUTPUT_FILE
  !define OUTPUT_FILE "zhixuetang-desktop-${APP_VERSION}-windows-x64-setup.exe"
!endif

Name "${APP_NAME} ${APP_VERSION}"
OutFile "${OUTPUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\ZhixuetangDesktop"
InstallDirRegKey HKCU "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID zlib

!define MUI_ICON "app.ico"
!define MUI_UNICON "app.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=2052 "CompanyName" "知学堂桌面端项目"
VIAddVersionKey /LANG=2052 "FileDescription" "${APP_NAME}安装程序"
VIAddVersionKey /LANG=2052 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "ProductVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "© 2026 知学堂桌面端项目贡献者"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "此安装包适用于 Windows x64。"
    Abort
  ${EndIf}
FunctionEnd

Section "安装"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "${PAYLOAD}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "知学堂桌面端项目"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\${APP_NAME}.lnk"
  Delete "$INSTDIR\${APP_EXE}"
  Delete "$INSTDIR\Uninstall.exe"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\使用说明.txt"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD-PARTY-NOTICES.md"
  Delete "$INSTDIR\第三方声明\LICENSE.txt"
  Delete "$INSTDIR\第三方声明\NOTICE.txt"
  Delete "$INSTDIR\ui\app.js"
  Delete "$INSTDIR\ui\fullscreen-controls.css"
  Delete "$INSTDIR\ui\fullscreen-overlay.js"
  Delete "$INSTDIR\ui\index.html"
  Delete "$INSTDIR\ui\live-chat.css"
  Delete "$INSTDIR\ui\live-chat.js"
  Delete "$INSTDIR\ui\media.js"
  Delete "$INSTDIR\ui\playback-controls.css"
  Delete "$INSTDIR\ui\playback-theme.css"
  Delete "$INSTDIR\ui\player-controls.js"
  Delete "$INSTDIR\ui\player-ui.js"
  Delete "$INSTDIR\ui\storage-migration.html"
  Delete "$INSTDIR\ui\styles.css"
  Delete "$INSTDIR\ui\zhihu.js"
  Delete "$INSTDIR\ui\assets\demo-poster.webp"
  Delete "$INSTDIR\ui\assets\demo.mp4"
  Delete "$INSTDIR\ui\assets\study.webp"
  RMDir "$INSTDIR\第三方声明"
  RMDir "$INSTDIR\ui\assets"
  RMDir "$INSTDIR\ui"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
