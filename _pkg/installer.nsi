Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "StrFunc.nsh"
${Using:StrFunc} StrStr

; 用 LZMA solid 压缩：同内容安装包再小 10-20%（修改意见 B6）
SetCompressor /SOLID lzma
SetCompressorDictSize 64

!define APP_NAME "视频提取 Studio"
!define APP_EXE "视频提取 Studio.exe"
!define APP_VERSION "2.1.2"
!define APP_PUBLISHER "小拙"
!define APP_ID "VideoExtractStudio"
!define APP_URL "https://github.com/luofu125/video-extract-studio"
!define APP_REG_UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"

Var UpdateFromPid

Name "${APP_NAME}"
OutFile "E:/涌现/发布/VideoExtractStudio-${APP_VERSION}-windows-amd64-setup.exe"
InstallDir "$LOCALAPPDATA\Programs\VideoExtractStudio"
InstallDirRegKey HKCU "Software\${APP_ID}" "InstallDir"
RequestExecutionLevel user

VIProductVersion "2.1.2.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "FileDescription" "${APP_NAME} 安装程序"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "${APP_PUBLISHER}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "运行 ${APP_NAME}"
!define MUI_FINISHPAGE_LINK "项目主页"
!define MUI_FINISHPAGE_LINK_LOCATION "${APP_URL}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"

; 应用内更新时带 /updatefrom=<pid> 启动：等旧进程退出再覆盖，装完自动重启
Function .onInit
  ${GetParameters} $R0
  ${GetOptions} $R0 "/updatefrom=" $UpdateFromPid
FunctionEnd

; 轮询旧进程是否还在（最多 15 秒）；用 tasklist 判断，不依赖 System 插件
Function WaitForOldProcess
  StrCmp $UpdateFromPid "" done
  StrCpy $R3 0
  loop:
    nsExec::ExecToStack 'tasklist /FI "PID eq $UpdateFromPid" /NH'
    Pop $0
    Pop $1
    ${StrStr} $2 $1 "$UpdateFromPid"
    StrCmp $2 "" done
    Sleep 500
    IntOp $R3 $R3 + 1
    IntCmp $R3 30 done loop done
    Goto loop
  done:
FunctionEnd

Section "安装 ${APP_NAME}" SecInstall
  SectionIn RO
  Call WaitForOldProcess
  SetOutPath "$INSTDIR"
  File /r "..\视频提取 Studio\*"
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "Software\${APP_ID}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\${APP_ID}" "Version" "${APP_VERSION}"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "DisplayIcon" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKCU "${APP_REG_UNINSTALL}" "URLInfoAbout" "${APP_URL}"
  WriteRegDWORD HKCU "${APP_REG_UNINSTALL}" "NoModify" 1
  WriteRegDWORD HKCU "${APP_REG_UNINSTALL}" "NoRepair" 1
  StrCmp $UpdateFromPid "" noRestart
  Exec '"$INSTDIR\${APP_EXE}"'
  noRestart:
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${APP_REG_UNINSTALL}"
  DeleteRegKey HKCU "Software\${APP_ID}"
SectionEnd
