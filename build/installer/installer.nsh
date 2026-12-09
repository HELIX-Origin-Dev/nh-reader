; NH Reader — Custom NSIS Installer Hooks (HELIX Origin)
; Ensures clean per-user installation under %LOCALAPPDATA%\Programs\NH Reader
; and registers Publisher + Docs URL metadata in Windows Add/Remove Programs.

!macro preInit
  SetRegView 64
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Programs\NH Reader"
  SetRegView 32
  WriteRegExpandStr HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation "$LOCALAPPDATA\Programs\NH Reader"
!macroend

!macro customInstall
  WriteRegStr SHCTX "${UNINSTALL_REGISTRY_KEY}" "Publisher" "HELIX Origin"
  WriteRegStr SHCTX "${UNINSTALL_REGISTRY_KEY}" "URLInfoAbout" "https://nh-reader.helix-origin.club/"
  WriteRegStr SHCTX "${UNINSTALL_REGISTRY_KEY}" "HelpLink" "https://github.com/HELIX-Origin-Dev/nh-reader/issues"
!macroend
