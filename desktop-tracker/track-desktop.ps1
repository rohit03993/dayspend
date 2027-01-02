param(
  [string]$ServerUrl = "https://365.paldigital.in"
)

$ErrorActionPreference = "SilentlyContinue"
$tokenFile = Join-Path $PSScriptRoot ".token"

# Add Win32 helper for foreground window & idle time detection
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class DesktopWin32 {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [StructLayout(LayoutKind.Sequential)]
  public struct LASTINPUTINFO {
    public uint cbSize;
    public uint dwTime;
  }

  [DllImport("user32.dll")]
  public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);

  public static uint GetIdleSeconds() {
    LASTINPUTINFO lii = new LASTINPUTINFO();
    lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
    if (!GetLastInputInfo(ref lii)) return 0;
    return ((uint)Environment.TickCount - lii.dwTime) / 1000;
  }
}
"@

function Get-AuthToken {
  if (Test-Path $tokenFile) {
    $t = (Get-Content $tokenFile -Raw).Trim()
    if ($t) { return $t }
  }
  Write-Host "=== 365 Tracker Desktop Setup ===" -ForegroundColor Cyan
  $phone = Read-Host "Enter your 10-digit Indian mobile number"
  $secPw = Read-Host "Enter your password" -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secPw)
  $pw = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)

  $body = @{ phone = $phone; password = $pw } | ConvertTo-Json
  $resp = Invoke-RestMethod -Uri "$ServerUrl/api/auth/login" -Method Post -ContentType "application/json" -Body $body
  if ($resp.token) {
    Set-Content -Path $tokenFile -Value $resp.token -NoNewline
    Write-Host "Logged in as $($resp.user.name)! Tracking started." -ForegroundColor Green
    return $resp.token
  }
  throw "Login failed."
}

$token = Get-AuthToken
if (-not $token) {
  Write-Host "Could not authenticate. Exiting." -ForegroundColor Red
  exit 1
}

Write-Host "Tracking active Windows desktop apps every 10s (syncs to $ServerUrl every 60s)..." -ForegroundColor Green
Write-Host "Keep this window minimized. Press Ctrl+C to stop." -ForegroundColor DarkGray

$secondsMap = @{}
$lastSync = Get-Date
$currentDate = (Get-Date).ToString("yyyy-MM-dd")
$currentHour = (Get-Date).Hour

while ($true) {
  Start-Sleep -Seconds 10

  $now = Get-Date
  $dStr = $now.ToString("yyyy-MM-dd")
  $hInt = $now.Hour

  # Reset per-hour accumulator if hour rolled over
  if ($dStr -ne $currentDate -or $hInt -ne $currentHour) {
    $secondsMap.Clear()
    $currentDate = $dStr
    $currentHour = $hInt
  }

  # Skip if user is idle > 3 minutes (180s)
  $idle = [DesktopWin32]::GetIdleSeconds()
  if ($idle -lt 180) {
    $hwnd = [DesktopWin32]::GetForegroundWindow()
    if ($hwnd -ne [IntPtr]::Zero) {
      [uint32]$procId = 0
      [void][DesktopWin32]::GetWindowThreadProcessId($hwnd, [ref]$procId)
      if ($procId -gt 0) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName) {
          $label = "PC: " + $proc.ProcessName
          if (-not $secondsMap.ContainsKey($label)) { $secondsMap[$label] = 0 }
          $secondsMap[$label] += 10
        }
      }
    }
  }

  # Sync every 60 seconds
  if (($now - $lastSync).TotalSeconds -ge 60) {
    $lastSync = $now
    $items = @()
    foreach ($k in $secondsMap.Keys) {
      $mins = [int][Math]::Round($secondsMap[$k] / 60.0)
      if ($mins -ge 1) {
        $items += @{
          date = $currentDate
          hour = $currentHour
          app_name = $k
          minutes = $mins
          category = "Desktop"
        }
      }
    }

    if ($items.Count -gt 0) {
      $payload = @{ items = $items } | ConvertTo-Json -Depth 4
      $headers = @{ Authorization = "Bearer $token" }
      try {
        [void](Invoke-RestMethod -Uri "$ServerUrl/api/phone-usage" -Method Post -Headers $headers -ContentType "application/json" -Body $payload)
        Write-Host "[$($now.ToString('HH:mm'))] Synced $($items.Count) desktop app(s)" -ForegroundColor DarkCyan
      } catch {
        Write-Host "[$($now.ToString('HH:mm'))] Sync error: $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  }
}
