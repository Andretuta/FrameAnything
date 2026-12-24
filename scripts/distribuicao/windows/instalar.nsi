Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

Name "FrameAnything"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\AdStudio"
RequestExecutionLevel user
SetCompressor /FINAL zlib
BrandingText "FrameAnything   |   Preview"
ShowInstDetails nevershow
ShowUninstDetails nevershow
VIProductVersion "${VERSAO}.0"
VIAddVersionKey "FileVersion" "${VERSAO}"
VIAddVersionKey "ProductVersion" "${VERSAO}"
VIAddVersionKey "FileDescription" "FrameAnything Setup"
VIAddVersionKey "ProductName" "FrameAnything"
VIAddVersionKey "LegalCopyright" "FrameAnything. See LICENSE.md and LICENCAS.md for notices."

!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\AdStudioLocal"
!define MUI_ICON "${ICONE}"
!define MUI_UNICON "${ICONE}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "$(WelcomeTitle)"
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
!insertmacro MUI_PAGE_WELCOME
!define MUI_DIRECTORYPAGE_TEXT_TOP "$(Where)"
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE ConferirPasta
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\AdStudio.exe"
!define MUI_FINISHPAGE_RUN_TEXT "$(OpenStudio)"
!define MUI_FINISHPAGE_TEXT "$(Finish)"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "PortugueseBR"

LangString WelcomeTitle ${LANG_ENGLISH} "Install FrameAnything"
LangString WelcomeTitle ${LANG_PORTUGUESEBR} "Instalar o FrameAnything"
LangString WelcomeText ${LANG_ENGLISH} "This installs FrameAnything, Codex and the video tools for your Windows account. Open Settings to connect your AI.$\r$\n$\r$\nMP4 export requires a supported NVIDIA GPU, drivers and Chrome or Edge.$\r$\n$\r$\nPreview release."
LangString WelcomeText ${LANG_PORTUGUESEBR} "O instalador prepara o FrameAnything, o Codex e as ferramentas de vídeo para o seu usuário. Abra Configurações para conectar a IA.$\r$\n$\r$\nPara exportar MP4, use uma placa NVIDIA compatível, o driver e Chrome ou Edge.$\r$\n$\r$\nVersão prévia."
LangString Where ${LANG_ENGLISH} "Choose an empty folder on a local drive. Projects stay in a separate folder in your profile."
LangString Where ${LANG_PORTUGUESEBR} "Escolha uma pasta vazia em um disco local. Seus projetos ficam em uma pasta separada no seu perfil."
LangString OpenStudio ${LANG_ENGLISH} "Open FrameAnything"
LangString OpenStudio ${LANG_PORTUGUESEBR} "Abrir o FrameAnything"
LangString Finish ${LANG_ENGLISH} "Open FrameAnything from the Start menu. Quit from the system tray or from Settings in the studio."
LangString Finish ${LANG_PORTUGUESEBR} "Abra o FrameAnything pelo menu Iniciar. Use o ícone ao lado do relógio ou as Configurações do estúdio para encerrar."
LangString Busy ${LANG_ENGLISH} "Quit FrameAnything from the system tray and try again."
LangString Busy ${LANG_PORTUGUESEBR} "Encerre o FrameAnything junto ao relógio e tente de novo."
LangString Unsupported ${LANG_ENGLISH} "This release requires 64-bit Windows."
LangString Unsupported ${LANG_PORTUGUESEBR} "Esta versão precisa do Windows x64."
LangString Detected ${LANG_ENGLISH} "FrameAnything is installed. Use Settings to check for updates. If a new installer is required, uninstall first. Your projects stay in a separate folder."
LangString Detected ${LANG_PORTUGUESEBR} "O FrameAnything já está instalado. Verifique as atualizações em Configurações. Se precisar do instalador completo, desinstale antes. Seus projetos ficam em outra pasta."
LangString TooLong ${LANG_ENGLISH} "Choose a shorter path, up to 120 characters."
LangString TooLong ${LANG_PORTUGUESEBR} "Escolha um caminho mais curto, de até 120 caracteres."
LangString ChooseLocal ${LANG_ENGLISH} "Choose an empty folder on a local drive."
LangString ChooseLocal ${LANG_PORTUGUESEBR} "Escolha uma pasta vazia em um disco local."
LangString Removable ${LANG_ENGLISH} "Select a fixed local drive. For a USB drive, use the portable version."
LangString Removable ${LANG_PORTUGUESEBR} "Escolha um disco fixo local. Para usar um pendrive, escolha a versão portátil."
LangString Taken ${LANG_ENGLISH} "This folder already contains files. Choose a new folder for FrameAnything."
LangString Taken ${LANG_PORTUGUESEBR} "Esta pasta já contém arquivos. Escolha uma pasta nova para o FrameAnything."
LangString FreeSpace ${LANG_ENGLISH} "The drive needs at least $2 MB of free space. Choose another drive or free up space."
LangString FreeSpace ${LANG_PORTUGUESEBR} "Esta unidade precisa de pelo menos $2 MB livres. Escolha outro disco ou libere espaço."

Var Teste
Var Arg
!macro VERIFICAR_USO
  System::Call 'kernel32::OpenEventW(i 0x100000,i 0,w "Local\AdStudio-Abrir-31722")p.r0'
  ${If} $0 != 0
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(Busy)" /SD IDOK
    SetErrorLevel 3
    Abort
  ${EndIf}
!macroend

Function .onInit
  StrCpy $LANGUAGE ${LANG_ENGLISH}
  IfSilent languageDone
    !insertmacro MUI_LANGDLL_DISPLAY
  languageDone:
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(Unsupported)" /SD IDOK
    Abort
  ${EndIf}
  StrCpy $Teste "0"
  ${GetParameters} $Arg
  ClearErrors
  ${GetOptions} $Arg "/TESTE" $0
  ${IfNot} ${Errors}
    StrCpy $Teste "1"
  ${EndIf}
  ; A prévia não instala em silêncio. O teste em pasta temporária deve
  ; sempre indicar /TESTE e uma pasta de destino separada.
  IfSilent 0 interativo
  StrCmp $Teste "1" 0 semteste
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\AdStudio" semteste interativo
  semteste:
    SetErrorLevel 5
    Abort
  interativo:
  !insertmacro VERIFICAR_USO
  ${If} $Teste == "0"
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\AdStudio"
    SetRegView 64
    ReadRegStr $0 HKCU "${CHAVE}" "InstallLocation"
    StrCmp $0 "" livre
    IfFileExists "$0\instalado.txt" 0 livre
      MessageBox MB_OK|MB_ICONEXCLAMATION "$(Detected)" /SD IDOK
      SetErrorLevel 4
      Abort
  ${EndIf}
  ; /TESTE pula as páginas. Valide a pasta também no teste silencioso.
  IfSilent 0 livre
    Call ConferirPasta
  livre:
FunctionEnd

Function ConferirPasta
  StrLen $0 "$INSTDIR"
  ${If} $0 > 120
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(TooLong)" /SD IDOK
    SetErrorLevel 6
    Abort
  ${EndIf}
  ${GetRoot} "$INSTDIR" $0
  StrLen $1 "$0"
  ${If} $1 != 2
  ${OrIf} $INSTDIR == "$0\"
  ${OrIf} $INSTDIR == "$0"
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(ChooseLocal)" /SD IDOK
    SetErrorLevel 6
    Abort
  ${EndIf}
  System::Call 'kernel32::GetDriveTypeW(w "$0\")i.r1'
  ${If} $1 != 3
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(Removable)" /SD IDOK
    SetErrorLevel 6
    Abort
  ${EndIf}
  IfFileExists "$INSTDIR\*.*" 0 livre
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(Taken)" /SD IDOK
    SetErrorLevel 4
    Abort
  livre:
  ; Margem para blocos de disco, ícone e desinstalador. Use MiB para evitar
  ; estouro do contador em unidades grandes.
  ${DriveSpace} "$0\" "/D=F /S=M" $1
  IntOp $2 ${TAMANHO} / 1024
  IntOp $2 $2 + 65
  ${If} $1 < $2
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(FreeSpace)" /SD IDOK
    SetErrorLevel 7
    Abort
  ${EndIf}
  SetErrorLevel 0
FunctionEnd

Section "FrameAnything"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "${ORIGEM}\AdStudio.exe"
  File "${ORIGEM}\LEIA-ME.txt"
  SetOutPath "$INSTDIR\app"
  File /r "${ORIGEM}\app\*.*"
  SetOutPath "$INSTDIR"
  FileOpen $0 "$INSTDIR\instalado.txt" w
  FileWrite $0 "AdStudioLocal-1"
  FileClose $0
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  ${If} $Teste == "0"
    CreateShortcut "$SMPROGRAMS\FrameAnything.lnk" "$INSTDIR\AdStudio.exe"
    SetRegView 64
    WriteRegStr HKCU "${CHAVE}" "DisplayName" "FrameAnything"
    WriteRegStr HKCU "${CHAVE}" "DisplayIcon" "$INSTDIR\AdStudio.exe"
    WriteRegStr HKCU "${CHAVE}" "Language" "$LANGUAGE"
    WriteRegStr HKCU "${CHAVE}" "DisplayVersion" "${VERSAO}"
    WriteRegStr HKCU "${CHAVE}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${CHAVE}" "UninstallString" '$\"$INSTDIR\Desinstalar.exe$\"'
    WriteRegDWORD HKCU "${CHAVE}" "NoModify" 1
    WriteRegDWORD HKCU "${CHAVE}" "NoRepair" 1
    WriteRegDWORD HKCU "${CHAVE}" "EstimatedSize" ${TAMANHO}
  ${EndIf}
SectionEnd

Function un.onInit
  SetRegView 64
  ReadRegStr $1 HKCU "${CHAVE}" "InstallLocation"
  ${If} $1 == $INSTDIR
    ReadRegStr $LANGUAGE HKCU "${CHAVE}" "Language"
  ${EndIf}
  !insertmacro VERIFICAR_USO
  StrCpy $1 ""
  FileOpen $0 "$INSTDIR\instalado.txt" r
  IfErrors invalido
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "AdStudioLocal-1" ok
  invalido:
    SetErrorLevel 4
    Abort
  ok:
FunctionEnd

; RMDir /r entra nos atalhos de pasta e apaga os arquivos do destino. O rmdir do Windows tira só o
; atalho, e o prefixo \\?\ alcança os caminhos longos que a atualização pode criar.
!macro APAGAR_PASTA nome
  nsExec::Exec '"$SYSDIR\cmd.exe" /d /c rmdir /s /q "\\?\$INSTDIR\${nome}"'
  Pop $5
!macroend

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ReadRegStr $0 HKCU "${CHAVE}" "InstallLocation"
  ${If} $0 == $INSTDIR
    Delete "$SMPROGRAMS\FrameAnything.lnk"
    DeleteRegKey HKCU "${CHAVE}"
  ${EndIf}
  ; A lista contém apenas os arquivos do estágio, sem curingas ou remoção recursiva.
  !include "${REMOCAO}"
  ; O botão de atualização cria app.anterior, app.troca e app.new-<código> e põe outra pasta no
  ; lugar de app. Depois dele, todas são do programa e saem inteiras.
  StrCpy $3 ""
  FindFirst $1 $2 "$INSTDIR\app.*"
  ${DoWhile} $2 != ""
    StrCpy $4 $2 8
    ${If} $2 == "app.anterior"
    ${OrIf} $2 == "app.troca"
    ${OrIf} $4 == "app.new-"
      !insertmacro APAGAR_PASTA "$2"
      StrCpy $3 "1"
    ${EndIf}
    FindNext $1 $2
  ${Loop}
  FindClose $1
  ${If} $3 == "1"
    !insertmacro APAGAR_PASTA "app"
  ${EndIf}
  Delete "$INSTDIR\instalado.txt"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
SectionEnd
