# Builds the NuGet package into ./build.out
# 1. Builds the client-side JS (npm) into the RCL's wwwroot. dotnet pack does not do this itself, and wwwroot is
#    not in git, so without this step the package would contain missing or stale JS (e.g. from another branch).
# 2. Stamps the version into the built umbraco-package.json.
# 3. Packs the RCL with that version.
$ErrorActionPreference = "Stop"

# Run from the repo root, wherever the script was called from.
Set-Location $PSScriptRoot

# Define the project file and configuration
$projectFile = "./Umbraco.Community.User2FA/Umbraco.Community.User2FA.csproj"
$clientDirectory = "./umbraco.community.user2fa.client"
$configuration = "Release"
$outputDirectory = "./build.out"
$version = "17.1.0"
$packageJsonPath = "./Umbraco.Community.User2FA/wwwroot/umbraco-package.json"

# MSBuild's static web assets step compares paths case-sensitively and trusts PWD. If the terminal was opened
# with different casing (e.g. ~/code vs ~/Code on macOS) the pack fails, so use the casing that is on disk.
$env:PWD = (& node -p "process.cwd()")

# Delete all files in the output directory
if (Test-Path $outputDirectory) {
    Remove-Item "$outputDirectory/*"
}

# Build the client-side JS into the RCL's wwwroot (vite empties the folder first)
Push-Location $clientDirectory
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed." }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Client build (npm run build) failed." }
} finally {
    Pop-Location
}

# Update the version in the built umbraco-package.json (after the client build, which recreates the file)
if (-not (Test-Path $packageJsonPath)) {
    throw "The file $packageJsonPath does not exist after the client build."
}
$packageJson = Get-Content $packageJsonPath | ConvertFrom-Json
$packageJson.version = $version
$packageJson | ConvertTo-Json -Depth 32 | Set-Content $packageJsonPath

# Pack the project into a NuGet package
dotnet pack $projectFile --configuration $configuration --output $outputDirectory /p:Version=$version

# Check if the pack was successful
if ($LASTEXITCODE -eq 0) {
    Write-Output "Pack successful."
} else {
    Write-Output "Pack failed."
    exit $LASTEXITCODE
}
