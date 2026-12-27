; SPDX-License-Identifier: AGPL-3.0-or-later
; Talking Clock for Windows: installs for this user only (no administrator rights needed).
Unicode true
!include "MUI2.nsh"
Name "Talking Clock"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Talking Clock"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\TalkingClock"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\TalkingClock.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Talking Clock.lnk" "$INSTDIR\TalkingClock.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Talking Clock.lnk" "$INSTDIR\TalkingClock.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Talking Clock"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Talking Clock.lnk"
  Delete "$DESKTOP\Talking Clock.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Talking Clock"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
