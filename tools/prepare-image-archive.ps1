# Safely inspect the supplied manuscript archive without running its contents.
# Writes only to Destination; does not modify repository manuscripts or a database.
[CmdletBinding()]
param(
  [string]$ArchivePath,
  [string]$Destination
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.Drawing
$repoRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if (-not $ArchivePath) {
  $workspaceRoot = Split-Path (Split-Path $repoRoot -Parent) -Parent
  $ArchivePath = Join-Path $workspaceRoot '博客原稿-含图片-20261211-1600.zip'
}
if (-not $Destination) {
  $Destination = Join-Path (Split-Path $repoRoot -Parent) '.artifacts\image-archive-audit'
}
$ArchivePath = [IO.Path]::GetFullPath($ArchivePath)
$Destination = [IO.Path]::GetFullPath($Destination).TrimEnd('\', '/')
$utf8 = [Text.UTF8Encoding]::new($false, $true)
function Get-BytesHash([byte[]]$Bytes) {
  $hasher = [Security.Cryptography.SHA256]::Create()
  try { return ([BitConverter]::ToString($hasher.ComputeHash($Bytes))).Replace('-', '').ToLowerInvariant() }
  finally { $hasher.Dispose() }
}
function Read-NormalizedText([string]$File) {
  return [IO.File]::ReadAllText($File, $utf8).TrimStart([char]0xFEFF).Replace("`r`n", "`n")
}
[IO.Directory]::CreateDirectory($Destination) | Out-Null
$archive = [IO.Compression.ZipFile]::OpenRead($ArchivePath)
$extracted = [Collections.Generic.List[string]]::new()
$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
try {
  $totalBytes = 0L
  foreach ($entry in $archive.Entries) {
    if ($entry.FullName -notmatch '\.(md|png|jpe?g|webp|gif)$') { continue }
    $relative = $entry.FullName.Replace('\', '/')
    if ($relative.StartsWith('/') -or $relative -match '(^|/)\.\.(/|$)' -or $relative -match '[\x00-\x1f<>:"|?*]') {
      throw 'Unsafe archive filename'
    }
    if (($entry.ExternalAttributes -shr 16 -band 0xF000) -eq 0xA000) { throw 'Archive symlinks are not supported' }
    $target = [IO.Path]::GetFullPath([IO.Path]::Combine($Destination, $relative))
    if (-not $target.StartsWith($Destination + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
      throw 'Archive path escapes destination'
    }
    if (-not $seen.Add($target)) { throw 'Archive contains duplicate output paths' }
    $totalBytes += $entry.Length
    if ($entry.Length -gt 10MB -or $totalBytes -gt 50MB) { throw 'Archive extraction size limit exceeded' }
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
    $entryStream = $entry.Open()
    $buffer = [IO.MemoryStream]::new()
    try {
      $entryStream.CopyTo($buffer)
      if ($buffer.Length -ne $entry.Length) { throw 'Archive entry length differs' }
      $bytes = $buffer.ToArray()
    } finally { $buffer.Dispose(); $entryStream.Dispose() }
    if ([IO.File]::Exists($target)) {
      if ((Get-BytesHash ([IO.File]::ReadAllBytes($target))) -ne (Get-BytesHash $bytes)) {
        throw "Destination contains a different file: $relative"
      }
    } else { [IO.File]::WriteAllBytes($target, $bytes) }
    $extracted.Add($relative)
  }
} finally { $archive.Dispose() }

$images = @($extracted | Where-Object { $_ -match '\.(png|jpe?g|webp|gif)$' } | ForEach-Object {
  $relative = $_
  $file = Join-Path $Destination $relative
  $bytes = [IO.File]::ReadAllBytes($file)
  $magic = ([BitConverter]::ToString($bytes, 0, [Math]::Min(12, $bytes.Length))).Replace('-', '').ToLowerInvariant()
  $mime = if ($magic.StartsWith('89504e470d0a1a0a')) { 'image/png' }
    elseif ($magic.StartsWith('ffd8ff')) { 'image/jpeg' }
    else { throw "Unsupported image signature: $relative" }
  if (($mime -eq 'image/png' -and $relative -notmatch '\.png$') -or ($mime -eq 'image/jpeg' -and $relative -notmatch '\.jpe?g$')) {
    throw "Image suffix does not match actual data: $relative"
  }
  $image = [Drawing.Image]::FromFile($file)
  try {
    [pscustomobject]@{
      relative = $relative
      local_file = $file
      width = $image.Width
      height = $image.Height
      mime = $mime
      magic = $magic
      sha256 = Get-BytesHash $bytes
      bytes = $bytes.Length
      referenced_by = [Collections.Generic.List[object]]::new()
    }
  } finally { $image.Dispose() }
})
$manifest = [IO.File]::ReadAllText((Join-Path $repoRoot 'content/import-20261211.json'), $utf8) | ConvertFrom-Json
$articles = @($manifest.articles | ForEach-Object {
  $article = $_
  $sourceBody = Read-NormalizedText (Join-Path $Destination $article.source)
  $repoBody = Read-NormalizedText (Join-Path $repoRoot ('content/' + $article.file))
  $references = @([regex]::Matches($sourceBody, '!\[([^\]]*)\]\(([^)]+)\)') | ForEach-Object {
    $alt = $_.Groups[1].Value
    $src = $_.Groups[2].Value
    $isLocal = $src -notmatch '^https?://'
    $matchImage = @($images | Where-Object { $_.relative -ceq $src })
    if ($isLocal -and $matchImage.Count -ne 1) { throw "Unresolved bundled image: $src" }
    if ($isLocal) { $matchImage[0].referenced_by.Add([pscustomobject]@{ slug = $article.slug; alt = $alt }) }
    [pscustomobject]@{
      alt = $alt
      source = $src
      local = $isLocal
      image_sha256 = if ($isLocal) { $matchImage[0].sha256 } else { $null }
      repository_placeholder = if ($isLocal) { '> 截图待补：' + $alt + '（原稿未附图片）' } else { $null }
    }
  })
  $expected = [regex]::Replace($sourceBody, '\A# [^\n]+\n+', '')
  foreach ($reference in $references | Where-Object local) {
    $expected = $expected.Replace(('![' + $reference.alt + '](' + $reference.source + ')'), $reference.repository_placeholder)
  }
  [pscustomobject]@{
    slug = $article.slug
    source = $article.source
    repository_file = 'content/' + $article.file
    repository_sha256 = Get-BytesHash ($utf8.GetBytes($repoBody))
    source_sha256 = Get-BytesHash ($utf8.GetBytes($sourceBody))
    source_matches_repository_after_header_and_placeholder_normalization = $expected.Trim() -ceq $repoBody.Trim()
    image_references = $references
  }
})
$external = @($articles.image_references | Where-Object { -not $_.local })
$report = [ordered]@{
  version = 1
  source_archive = $ArchivePath
  archive_sha256 = Get-BytesHash ([IO.File]::ReadAllBytes($ArchivePath))
  extracted_root = $Destination
  counts = [ordered]@{
    markdown_files = @($extracted | Where-Object { $_ -match '\.md$' }).Count
    published_unique_articles = $articles.Count
    archive_image_files = $images.Count
    unique_image_hashes = @($images.sha256 | Select-Object -Unique).Count
    referenced_archive_images = @($images | Where-Object { $_.referenced_by.Count -gt 0 }).Count
    unreferenced_archive_images = @($images | Where-Object { $_.referenced_by.Count -eq 0 }).Count
    external_image_references = $external.Count
  }
  images = $images
  articles = $articles
  duplicates = $manifest.duplicates
  unresolved = @($articles | ForEach-Object {
    $outside = @($_.image_references | Where-Object { -not $_.local })
    if ($outside.Count) { [pscustomobject]@{ slug = $_.slug; reason = 'External images are not bundled in this ZIP'; urls = @($outside.source) } }
  })
  notes = @(
    'Only Markdown and supported image files are extracted. No archive content is executed.',
    'Unreferenced original screenshots are not a substitute for article image references.',
    'Preserve unreferenced screenshots privately in the original ZIP backup; do not publish as article content.'
  )
}
$reportPath = Join-Path $Destination 'image-mapping.json'
[IO.File]::WriteAllText($reportPath, (($report | ConvertTo-Json -Depth 15) + "`n"), [Text.UTF8Encoding]::new($false))
[pscustomobject]@{ report = $reportPath; counts = $report.counts } | ConvertTo-Json -Depth 4
