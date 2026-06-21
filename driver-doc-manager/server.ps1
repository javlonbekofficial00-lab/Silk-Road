# SILK ROAD SAFETY - Lightweight Native PowerShell Web Server
# Serves the public/ folder on http://localhost:3000 (Secure Context for Crypto API)

$port = 3000
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$port/")

try {
    $listener.Start()
    Write-Host "==============================================" -ForegroundColor Yellow
    Write-Host "SILK ROAD SAFETY - Server muvaffaqiyatli ishga tushdi!" -ForegroundColor Green
    Write-Host "Veb-saytga kirish uchun brauzeringizda quyidagi havolani oching:" -ForegroundColor White
    Write-Host "http://localhost:$port/" -ForegroundColor Cyan
    Write-Host "==============================================" -ForegroundColor Yellow
    Write-Host "Serverni to'xtatish uchun ushbu oynani yoping yoki Ctrl+C ni bosing." -ForegroundColor Gray
} catch {
    Write-Error "Serverni ishga tushirib bo'lmadi. Port $port band bo'lishi mumkin: $_"
    exit 1
}

$publicDir = Join-Path $PSScriptRoot "public"

while ($listener.IsListening) {
    try {
        $context = $listener.GetContext()
        $req = $context.Request
        $res = $context.Response
        
        $rawPath = $req.Url.LocalPath
        if ($rawPath -eq "/" -or $rawPath -eq "") {
            $rawPath = "/login.html"
        }
        
        # Prevent path traversal attacks
        $sanitizedPath = $rawPath.Replace("..", "").TrimStart('/')
        $filePath = Join-Path $publicDir $sanitizedPath
        
        if (Test-Path $filePath -PathType Leaf) {
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            
            # Set appropriate content-type
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            switch ($ext) {
                ".html" { $res.ContentType = "text/html; charset=utf-8" }
                ".css" { $res.ContentType = "text/css; charset=utf-8" }
                ".js" { $res.ContentType = "application/javascript; charset=utf-8" }
                ".png" { $res.ContentType = "image/png" }
                ".jpg" { $res.ContentType = "image/jpeg" }
                ".jpeg" { $res.ContentType = "image/jpeg" }
                ".gif" { $res.ContentType = "image/gif" }
                ".svg" { $res.ContentType = "image/svg+xml" }
                default { $res.ContentType = "application/octet-stream" }
            }
            
            # Add security headers (10000000% security)
            $res.Headers.Add("X-Content-Type-Options", "nosniff")
            $res.Headers.Add("X-Frame-Options", "DENY")
            $res.Headers.Add("X-XSS-Protection", "1; mode=block")
            $res.Headers.Add("Referrer-Policy", "no-referrer")
            
            $res.ContentLength64 = $bytes.Length
            $res.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            # File not found
            $res.StatusCode = 404
            $res.ContentType = "text/html; charset=utf-8"
            $errHtml = "<html><body style='font-family:sans-serif;background:#07090e;color:#f8fafc;padding:50px;text-align:center;'><h2>404 - Sahifa topilmadi</h2><p>SILK ROAD SAFETY serveri so'ralgan faylni topa olmadi.</p></body></html>"
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes($errHtml)
            $res.OutputStream.Write($errBytes, 0, $errBytes.Length)
        }
    } catch {
        # Silent fail for broken connections
    } finally {
        if ($null -ne $res) {
            try { $res.Close() } catch {}
        }
    }
}
