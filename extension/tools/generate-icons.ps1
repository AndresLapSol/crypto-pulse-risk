# generate-icons.ps1
#
# Genera los iconos PNG de la extensión (16/32/48/128 px) usando
# System.Drawing (disponible nativamente en Windows PowerShell 5.1, sin
# instalar nada). Dibuja un mini gráfico de barras verde/amarillo/rojo sobre
# un fondo circular oscuro, evocando el emoji 📊 del proyecto original.
#
# Este script NO forma parte del paquete de la extensión: vive en tools/ y
# no se referencia desde manifest.json. Solo se ejecuta una vez (o cuando se
# quiera regenerar el icono) para producir extension/icons/icon*.png.

Add-Type -AssemblyName System.Drawing

$sizes = 16, 32, 48, 128
$outDir = Join-Path $PSScriptRoot "..\icons"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $g.Clear([System.Drawing.Color]::Transparent)

    $bg = [System.Drawing.Color]::FromArgb(255, 14, 17, 23)
    $g.FillEllipse((New-Object System.Drawing.SolidBrush($bg)), 0, 0, $size, $size)

    $barColors = @(
        [System.Drawing.Color]::FromArgb(255, 76, 175, 80),
        [System.Drawing.Color]::FromArgb(255, 255, 193, 7),
        [System.Drawing.Color]::FromArgb(255, 244, 67, 54)
    )
    $barWidth = [Math]::Max(1, [int]($size / 6))
    $gap = [int]($barWidth * 0.6)
    $heights = @(0.4, 0.7, 0.55)
    $startX = [int]($size * 0.18)

    for ($i = 0; $i -lt 3; $i++) {
        $h = [int]($size * 0.6 * $heights[$i])
        $x = $startX + ($i * ($barWidth + $gap))
        $y = [int]($size * 0.75) - $h
        $brush = New-Object System.Drawing.SolidBrush($barColors[$i])
        $g.FillRectangle($brush, $x, $y, $barWidth, $h)
    }

    $g.Dispose()
    $bmp.Save((Join-Path $outDir "icon$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

Write-Host "Iconos generados en $outDir"
