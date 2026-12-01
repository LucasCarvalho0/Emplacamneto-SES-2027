Add-Type -AssemblyName System.Drawing

$iconDir = Join-Path $PSScriptRoot '..\apps\web\public\icons'
New-Item -ItemType Directory -Path $iconDir -Force | Out-Null

foreach ($size in @(192, 512)) {
  $bitmap = [System.Drawing.Bitmap]::new($size, $size)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $scale = $size / 512.0
  $graphics.ScaleTransform($scale, $scale)
  $graphics.Clear([System.Drawing.Color]::FromArgb(11, 61, 145))
  $plate = [System.Drawing.RectangleF]::new(48, 105, 416, 302)
  $platePath = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $platePath.AddArc(48, 105, 68, 68, 180, 90)
  $platePath.AddArc(396, 105, 68, 68, 270, 90)
  $platePath.AddArc(396, 339, 68, 68, 0, 90)
  $platePath.AddArc(48, 339, 68, 68, 90, 90)
  $platePath.CloseFigure()
  $graphics.FillPath([System.Drawing.Brushes]::White, $platePath)
  $border = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(8, 43, 102), 14)
  $graphics.DrawPath($border, $platePath)
  $brandBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(11, 61, 145))
  $graphics.FillRectangle($brandBrush, 58, 112, 396, 78)
  $headerFont = [System.Drawing.Font]::new('Arial', 25, [System.Drawing.FontStyle]::Bold)
  $headerFormat = [System.Drawing.StringFormat]::new()
  $headerFormat.Alignment = [System.Drawing.StringAlignment]::Center
  $graphics.DrawString('EMPLACAMENTO', $headerFont, [System.Drawing.Brushes]::White, [System.Drawing.RectangleF]::new(64, 129, 384, 44), $headerFormat)
  $seseFont = [System.Drawing.Font]::new('Arial', 88, [System.Drawing.FontStyle]::Bold)
  $seseFormat = [System.Drawing.StringFormat]::new()
  $seseFormat.Alignment = [System.Drawing.StringAlignment]::Center
  $brandLetters = 'SES' + [char]0x00C9
  $graphics.DrawString($brandLetters, $seseFont, $brandBrush, [System.Drawing.RectangleF]::new(50, 195, 412, 180), $seseFormat)
  $path = Join-Path $iconDir "sese-plate-$size.png"
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $seseFormat.Dispose(); $seseFont.Dispose(); $headerFormat.Dispose(); $headerFont.Dispose(); $border.Dispose(); $brandBrush.Dispose(); $platePath.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
