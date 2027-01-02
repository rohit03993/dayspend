param(
  [string]$ServerUrl = "https://365.paldigital.in"
)

$ErrorActionPreference = "SilentlyContinue"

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

function Resolve-SmartAppName($proc) {
  $p = $proc.ProcessName
  $t = $proc.MainWindowTitle
  if (-not $p) { return $null }

  if ($p -match "Cursor") { return "PC: Cursor AI" }
  if ($p -match "Antigravity") { return "PC: Antigravity" }
  if ($p -eq "Code") { return "PC: VS Code" }
  if ($p -match "WhatsApp") { return "PC: WhatsApp" }
  if ($p -match "WINWORD") { return "PC: Word" }
  if ($p -match "EXCEL") { return "PC: Excel" }

  if ($p -match "chrome|msedge|brave|firefox") {
    if ($t -match "Grok") { return "PC: Grok AI" }
    if ($t -match "ChatGPT") { return "PC: ChatGPT" }
    if ($t -match "Claude") { return "PC: Claude AI" }
    if ($t -match "Gemini") { return "PC: Gemini AI" }
    if ($t -match "WhatsApp") { return "PC: WhatsApp Web" }
    if ($t -match "YouTube") { return "PC: YouTube" }
    if ($t -match "365|Pal Digital") { return "PC: 365 Tracker" }
    if ($p -eq "chrome") { return "PC: Chrome" }
    if ($p -eq "msedge") { return "PC: Edge" }
    return "PC: $p"
  }

  return "PC: $p"
}

Write-Host "Tracking Windows desktop & AI tools every 10s (syncs to $ServerUrl every 60s)..." -ForegroundColor Green

$secondsMap = @{}
$lastSync = Get-Date
$currentDate = (Get-Date).ToString("yyyy-MM-dd")
$currentHour = (Get-Date).Hour

while ($true) {
  Start-Sleep -Seconds 10

  $now = Get-Date
  $dStr = $now.ToString("yyyy-MM-dd")
  $hInt = $now.Hour

  if ($dStr -ne $currentDate -or $hInt -ne $currentHour) {
    $secondsMap.Clear()
    $currentDate = $dStr
    $currentHour = $hInt
  }

  $idle = [DesktopWin32]::GetIdleSeconds()
  if ($idle -lt 180) {
    $hwnd = [DesktopWin32]::GetForegroundWindow()
    if ($hwnd -ne [IntPtr]::Zero) {
      [uint32]$procId = 0
      [void][DesktopWin32]::GetWindowThreadProcessId($hwnd, [ref]$procId)
      if ($procId -gt 0) {
        $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
        $label = Resolve-SmartAppName $proc
        if ($label) {
          if (-not $secondsMap.ContainsKey($label)) { $secondsMap[$label] = 0 }
          $secondsMap[$label] += 10
        }
      }
    }
  }

  if (($now - $lastSync).TotalSeconds -ge 60) {
    $lastSync = $now
    $items = @()
    foreach ($k in $secondsMap.Keys) {
      # Count if active >= 20s in this hour
      if ($secondsMap[$k] -ge 20) {
        $mins = [int][Math]::Max(1, [Math]::Round($secondsMap[$k] / 60.0))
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
      try {
        [void](Invoke-RestMethod -Uri "$ServerUrl/api/phone-usage" -Method Post -ContentType "application/json" -Body $payload)
        Write-Host "[$($now.ToString('HH:mm'))] Synced $($items.Count) desktop app(s)" -ForegroundColor DarkCyan
      } catch {}
    }
  }
}
