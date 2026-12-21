[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$AppDir,
    [Parameter(Mandatory=$true)][string]$Output,
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Za-z0-9.-]{3,50}$')][string]$IdentityName,
    [Parameter(Mandatory=$true)][ValidatePattern('^CN=.+$')][string]$Publisher,
    [Parameter(Mandatory=$true)][string]$PublisherDisplayName,
    [Parameter(Mandatory=$true)][string]$DisplayName,
    [Parameter(Mandatory=$true)][ValidatePattern('^\d+\.\d+\.\d+\.0$')][string]$Version
)
$ErrorActionPreference = 'Stop'
$app = (Resolve-Path -LiteralPath $AppDir).Path
if (-not (Test-Path -LiteralPath (Join-Path $app 'Guardian.exe'))) { throw 'Build Guardian with PyInstaller first.' }
$outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Output)
if ([IO.Path]::GetExtension($outputPath) -ne '.msix') { throw 'Output must be an .msix file.' }
if (Test-Path -LiteralPath $outputPath) { throw 'Output already exists; choose a new filename.' }
$stage = Join-Path ([IO.Path]::GetTempPath()) ('Guardian-MSIX-' + [guid]::NewGuid().ToString('N'))
New-Item -Path $stage -ItemType Directory | Out-Null
Get-ChildItem -LiteralPath $app -Force | Copy-Item -Destination $stage -Recurse
$assets = New-Item -Path (Join-Path $stage 'Assets') -ItemType Directory
Add-Type -AssemblyName System.Drawing
$iconPath = Join-Path $PSScriptRoot '..\..\frontend\assets\guardian.ico'
$icon = [System.Drawing.Icon]::new((Resolve-Path -LiteralPath $iconPath).Path, 256, 256)
try {
  $source = $icon.ToBitmap()
  foreach ($spec in @(@{Name='StoreLogo.png'; Size=50}, @{Name='Square44x44Logo.png'; Size=44}, @{Name='Square150x150Logo.png'; Size=150})) {
    $canvas = [System.Drawing.Bitmap]::new([int]$spec.Size, [int]$spec.Size)
    $graphics = [System.Drawing.Graphics]::FromImage($canvas)
    try {
      $graphics.Clear([System.Drawing.Color]::Transparent)
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.DrawImage($source, 0, 0, [int]$spec.Size, [int]$spec.Size)
      $canvas.Save((Join-Path $assets.FullName $spec.Name), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose(); $canvas.Dispose() }
  }
  $source.Dispose()
} finally { $icon.Dispose() }

[xml]$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'AppxManifest.template.xml') -Raw
$ns = [System.Xml.XmlNamespaceManager]::new($manifest.NameTable)
$ns.AddNamespace('f','http://schemas.microsoft.com/appx/manifest/foundation/windows10')
$ns.AddNamespace('uap','http://schemas.microsoft.com/appx/manifest/uap/windows10')
$identity = $manifest.SelectSingleNode('/f:Package/f:Identity',$ns)
$identity.SetAttribute('Name',$IdentityName)
$identity.SetAttribute('Publisher',$Publisher)
$identity.SetAttribute('Version',$Version)
$manifest.SelectSingleNode('/f:Package/f:Properties/f:DisplayName',$ns).InnerText = $DisplayName
$manifest.SelectSingleNode('/f:Package/f:Properties/f:PublisherDisplayName',$ns).InnerText = $PublisherDisplayName
$manifest.SelectSingleNode('/f:Package/f:Applications/f:Application/uap:VisualElements',$ns).SetAttribute('DisplayName',$DisplayName)
$manifest.Save((Join-Path $stage 'AppxManifest.xml'))
$kit = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$makeappx = Get-ChildItem -Path (Join-Path $kit '*\x64\makeappx.exe') -ErrorAction SilentlyContinue |
  Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (-not $makeappx) { throw 'Windows SDK MakeAppx.exe was not found.' }
New-Item -Path (Split-Path $outputPath -Parent) -ItemType Directory -Force | Out-Null
& $makeappx.FullName pack /d $stage /p $outputPath
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx package validation failed.' }
# Unpack the package for a structural verification; no package is installed or trusted.
$verify = Join-Path ([IO.Path]::GetTempPath()) ('Guardian-MSIX-Verify-' + [guid]::NewGuid().ToString('N'))
& $makeappx.FullName unpack /p $outputPath /d $verify
if ($LASTEXITCODE -ne 0) { throw 'MakeAppx unpack validation failed.' }
foreach ($required in @('AppxManifest.xml','Guardian.exe','Assets\StoreLogo.png','Assets\Square44x44Logo.png','Assets\Square150x150Logo.png','_internal\frontend\index.html')) {
  if (-not (Test-Path -LiteralPath (Join-Path $verify $required))) { throw "Missing packaged file: $required" }
}
[xml]$verifiedManifest = Get-Content -LiteralPath (Join-Path $verify 'AppxManifest.xml') -Raw
if ($verifiedManifest.Package.Identity.Name -ne $IdentityName -or $verifiedManifest.Package.Identity.Publisher -ne $Publisher) { throw 'Identity mismatch.' }
Write-Host "Validated unsigned Store candidate: $outputPath"
