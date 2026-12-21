param([string]$Destination = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot 'Guardian Desktop.pyw'
$python = (Get-Command pythonw.exe -CommandType Application | Select-Object -First 1).Source
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut((Join-Path $Destination 'Guardian Desktop.lnk'))
$shortcut.TargetPath = $python
$shortcut.Arguments = '"' + $launcher + '"'
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.IconLocation = (Join-Path $PSScriptRoot 'frontend\assets\guardian.ico') + ',0'
$shortcut.Description = 'Open Guardian and start local monitoring'
$shortcut.Save()
