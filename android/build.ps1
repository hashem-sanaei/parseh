$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
if(!$env:JAVA_HOME -or !$env:ANDROID_HOME){throw "Set JAVA_HOME and ANDROID_HOME first"}
$env:Path="$env:JAVA_HOME\bin;$env:Path"
$bt="$env:ANDROID_HOME\build-tools\35.0.0"
$jar="$env:ANDROID_HOME\platforms\android-35\android.jar"
$src=$PSScriptRoot
$work=New-Item -ItemType Directory -Path "$env:TEMP\$([guid]::NewGuid())"
Push-Location $work
try {
New-Item -ItemType Directory classes,gen,assets | Out-Null
Copy-Item "$src/assets/phone.js","$src/../docs/studio.js","$src/../docs/studio.css","$src/../docs/vendor/lucide.min.js","$src/../docs/vendor/lucide-license.txt","$src/assets/map.html","$src/../docs/streets.js","$src/../docs/vendor/leaflet.js","$src/../docs/vendor/leaflet.css","$src/../docs/vendor/leaflet-license.txt" assets
Copy-Item "$src/../docs/vendor/vazirmatn-arabic-wght-normal.woff2" assets/font.woff2
$docs=Join-Path $src '../docs'
New-Item -ItemType Directory assets/editor | Out-Null
Copy-Item "$docs/vendor","$docs/art" assets/editor -Recurse
foreach ($item in 'style.css','interface.css','studio.css','studio.js','drafts.js','journal.js','share.js','trip.js','transit.js','streets.js'){
 Copy-Item "$docs/$item" assets/editor
}
Copy-Item "$src/assets/editor.js","$src/assets/editor.css" assets/editor
$html=[IO.File]::ReadAllText("$docs/index.html")
$html=$html -replace '<script async src="https://telegram.org/[^"]+"></script>','<link rel="stylesheet" href="editor.css"><script src="editor.js"></script>'
$html=$html -replace '<link rel="manifest"[^>]+><link rel="apple-touch-icon"[^>]+>',''
$html=$html -replace '<script src="record.js[^"]+"></script>',''
if($html.Contains('telegram.org/js') -or !$html.Contains('editor.js')){throw "Unexpected editor template"}
[IO.File]::WriteAllText((Join-Path $work 'assets/editor/index.html'),$html,(New-Object Text.UTF8Encoding($false)))
& "$bt\aapt2.exe" compile --dir "$src\res" -o res.zip
& "$bt\aapt2.exe" link -A assets -o base.apk -I $jar --manifest "$src\AndroidManifest.xml" --java gen res.zip
$files=(Get-ChildItem "$src\*.java","gen\dev\pages\parsehjournal\*.java").FullName
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar;$bt\core-lambda-stubs.jar" -d classes $files
jar cf code.jar -C classes .
java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --lib $jar --min-api 26 --output . code.jar
py -c "import zipfile;zipfile.ZipFile('base.apk','a').write('classes.dex',compress_type=zipfile.ZIP_DEFLATED)"
& "$bt\zipalign.exe" -f -p 4 base.apk aligned.apk
$vault="$env:LOCALAPPDATA\ParsehSigning"
New-Item -Force -ItemType Directory $vault | Out-Null
if(!(Test-Path "$vault\pass.xml")){
 $pw=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
 ConvertTo-SecureString $pw -AsPlainText -Force | Export-Clixml "$vault\pass.xml"
}
$env:PARSEH_PASS=[Net.NetworkCredential]::new('',(Import-Clixml "$vault\pass.xml")).Password
if(!(Test-Path "$vault\release.p12")){
 keytool -genkeypair -storetype PKCS12 -keystore "$vault\release.p12" -alias parseh -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Parseh' -storepass:env PARSEH_PASS
}
$out="$work\Parseh.apk"
java -jar "$bt\lib\apksigner.jar" sign --min-sdk-version 23 --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --ks "$vault\release.p12" --ks-pass env:PARSEH_PASS --out $out aligned.apk
java -jar "$bt\lib\apksigner.jar" verify --min-sdk-version 23 --verbose --print-certs $out
& "$bt\aapt2.exe" dump badging $out | Select-Object -First 8

Write-Output $out
} finally { Remove-Item Env:PARSEH_PASS -ErrorAction SilentlyContinue; Pop-Location }
