# Rakshak desktop: live speech recognition with Windows' built-in recogniser (offline).
# Prints one line per event:  P:<partial text>   F:<final sentence>   L:<level 0-100>   E:<error>
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try {
  Add-Type -AssemblyName System.Speech
  $culture = $args[0]; if (-not $culture) { $culture = 'en-US' }
  $info = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Where-Object { $_.Culture.Name -eq $culture } | Select-Object -First 1
  if (-not $info) { $info = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq 'en' } | Select-Object -First 1 }
  if (-not $info) { [Console]::Out.WriteLine('E:no-recognizer'); exit 2 }
  $r = New-Object System.Speech.Recognition.SpeechRecognitionEngine($info)
  $r.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $r.SetInputToDefaultAudioDevice()
  $r.BabbleTimeout = [TimeSpan]::FromSeconds(0)
  $r.EndSilenceTimeout = [TimeSpan]::FromSeconds(0.8)
  Register-ObjectEvent -InputObject $r -EventName SpeechHypothesized -Action { [Console]::Out.WriteLine('P:' + $EventArgs.Result.Text); [Console]::Out.Flush() } | Out-Null
  Register-ObjectEvent -InputObject $r -EventName SpeechRecognized -Action { if ($EventArgs.Result.Confidence -gt 0.15) { [Console]::Out.WriteLine('F:' + $EventArgs.Result.Text); [Console]::Out.Flush() } } | Out-Null
  Register-ObjectEvent -InputObject $r -EventName AudioLevelUpdated -Action { [Console]::Out.WriteLine('L:' + $EventArgs.AudioLevel); [Console]::Out.Flush() } | Out-Null
  $r.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
  [Console]::Out.WriteLine('R:ready'); [Console]::Out.Flush()
  while ($true) { Wait-Event -Timeout 1 | Out-Null }
} catch {
  [Console]::Out.WriteLine('E:' + $_.Exception.Message); [Console]::Out.Flush(); exit 1
}
