// Filesystem-only fixtures. Does not open a connection or read database credentials.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { readManifest, repairSql, safeUploads } = require('./archive-article-media.cjs')
const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'devlog-media-fixture-'))
const content = path.join(fixture, 'content')
const uploads = path.join(fixture, 'uploads')
const manifestFile = path.join(content, 'manifest.json')
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jp1sAAAAASUVORK5CYII=',
  'base64',
)
const hash = digest(image)
const filename = `images/${hash}.png`
const markdown = `## 标题\n\n![中文'与反斜线\\](/uploads/${filename})\n\nconst x = "引号"\n`
const manifest = {
  version: 1,
  source_archive: 'fixture.zip',
  source_archive_sha256: digest('fixture'),
  assets: [
    {
      path: filename,
      file: `media/${hash}.png`,
      sha256: hash,
      size_bytes: image.length,
      mime: 'image/png',
      width: 1,
      height: 1,
      article_slug: 'fixture-post',
      source: 'images/fixture.png',
    },
  ],
  articles: [
    {
      slug: 'fixture-post',
      file: 'posts/fixture-post.md',
      previous_content_sha256: digest('old'),
      content_sha256: digest(markdown),
    },
  ],
}
const checks = []
function save(value = manifest) {
  fs.writeFileSync(manifestFile, JSON.stringify(value))
}
function run(args) {
  return spawnSync(
    process.execPath,
    [path.join(__dirname, 'archive-article-media.cjs'), '--manifest', manifestFile, ...args],
    { encoding: 'utf8' },
  )
}
try {
  fs.mkdirSync(path.join(content, 'media'), { recursive: true })
  fs.mkdirSync(path.join(content, 'posts'), { recursive: true })
  fs.writeFileSync(path.join(content, `media/${hash}.png`), image)
  fs.writeFileSync(path.join(content, 'posts/fixture-post.md'), markdown)
  save()
  const initial = fs.readdirSync(fixture).join(',')
  const plan = run([])
  assert.equal(plan.status, 0, plan.stderr)
  assert.equal(JSON.parse(plan.stdout).mode, 'plan')
  assert.equal(fs.readdirSync(fixture).join(','), initial)
  assert.equal(fs.existsSync(uploads), false)
  checks.push('default plan validates sources without filesystem or database mutation')

  for (const args of [
    ['--prepare'],
    ['--prepare', '--uploads', 'relative', '--sql', path.join(fixture, 'repair.sql')],
    ['--verify-files'],
  ])
    assert.notEqual(run(args).status, 0)
  checks.push('mutating preparation requires explicit absolute destinations')
  const reportOverManifest = run(['--report', manifestFile])
  assert.notEqual(reportOverManifest.status, 0)
  assert.deepEqual(JSON.parse(fs.readFileSync(manifestFile, 'utf8')), manifest)
  const sameOutput = path.join(fixture, 'same-output.sql')
  assert.notEqual(
    run(['--prepare', '--uploads', uploads, '--sql', sameOutput, '--report', sameOutput]).status,
    0,
  )
  assert.equal(fs.existsSync(uploads), false)
  checks.push('report and SQL outputs cannot overwrite source content or each other')

  const sqlPath = path.join(fixture, 'repair.sql')
  const prepared = run(['--prepare', '--uploads', uploads, '--sql', sqlPath])
  assert.equal(prepared.status, 0, prepared.stderr)
  assert.equal(JSON.parse(prepared.stdout).files.copied, 1)
  assert.equal(digest(fs.readFileSync(path.join(uploads, filename))), hash)
  const sql = fs.readFileSync(sqlPath, 'utf8')
  assert.ok(
    sql.includes('START TRANSACTION;') &&
      sql.includes('ROLLBACK;') &&
      sql.includes('RESIGNAL;') &&
      sql.includes('FOR UPDATE;'),
  )
  assert.ok(sql.includes('status') && sql.includes('deleted=0'))
  assert.ok(sql.includes(`X'${Buffer.from(markdown).toString('hex')}'`))
  assert.ok(sql.includes(`X'${image.toString('hex')}'`))
  assert.ok(!sql.includes("![中文'"), 'content is hex-encoded rather than quoted SQL text')
  assert.ok(
    !sql.includes('DELETE FROM') && !sql.includes('REPLACE INTO') && !sql.includes('TRUNCATE'),
  )
  checks.push('prepare copies exact bytes and produces guarded transactional hex-literal SQL')

  const repeated = run(['--prepare', '--uploads', uploads, '--sql', sqlPath])
  assert.equal(repeated.status, 0, repeated.stderr)
  assert.deepEqual(JSON.parse(repeated.stdout).files, { copied: 0, existing: 1 })
  assert.equal(fs.readFileSync(sqlPath, 'utf8'), sql)
  assert.equal(run(['--verify-files', '--uploads', uploads]).status, 0)
  checks.push('repeat preparation is idempotent and verifies already-stored files')

  fs.writeFileSync(path.join(uploads, filename), 'different existing bytes')
  assert.throws(() => safeUploads(uploads, readManifest(manifestFile).assets, false), /differs/)
  assert.equal(fs.readFileSync(path.join(uploads, filename), 'utf8'), 'different existing bytes')
  fs.writeFileSync(path.join(uploads, filename), image)
  checks.push('existing different media is rejected without overwrite')

  const modified = structuredClone(manifest)
  modified.assets[0].file = '../outside.png'
  save(modified)
  assert.throws(() => readManifest(manifestFile), /media path/)
  save({ ...manifest, assets: [manifest.assets[0], manifest.assets[0]] })
  assert.throws(() => readManifest(manifestFile), /duplicate media path/)
  save({ ...manifest, articles: [{ ...manifest.articles[0], content_sha256: digest('edited') }] })
  assert.throws(() => readManifest(manifestFile), /Article checksum/)
  save(manifest)
  fs.writeFileSync(path.join(content, `media/${hash}.png`), Buffer.from('not an image'))
  assert.throws(() => readManifest(manifestFile), /Image checksum/)
  fs.writeFileSync(path.join(content, `media/${hash}.png`), image)
  checks.push('traversal, duplicate mapping, edited article and corrupt source are rejected')

  const outside = path.join(fixture, 'outside')
  fs.mkdirSync(outside)
  const unsafe = path.join(fixture, 'unsafe-uploads')
  fs.mkdirSync(unsafe)
  fs.symlinkSync(outside, path.join(unsafe, 'images'), 'junction')
  assert.throws(
    () => safeUploads(unsafe, readManifest(manifestFile).assets, false),
    /Unsafe images/,
  )
  assert.deepEqual(fs.readdirSync(outside), [])
  checks.push('upload-directory junction cannot redirect writes outside the selected root')

  const data = readManifest(manifestFile)
  assert.equal(repairSql(data), sql)
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2))
} finally {
  // Only remove the exact temporary directory created by this process.
  const resolved = path.resolve(fixture)
  const prefix = path.join(path.resolve(os.tmpdir()), 'devlog-media-fixture-')
  if (resolved.startsWith(prefix)) fs.rmSync(resolved, { recursive: true, force: true })
}
