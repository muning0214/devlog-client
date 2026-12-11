// Offline article-image repair planner. This tool never connects to a database.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const digest = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex')
const shaPattern = /^[a-f0-9]{64}$/
const normalize = (value) => value.replace(/\r\n/g, '\n')
const fail = (message) => {
  throw new Error(message)
}

function options(argv) {
  const result = { manifest: path.resolve(__dirname, '../content/media-manifest-20261211.json') }
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if (flag === '--prepare') result.prepare = true
    else if (flag === '--verify-files') result.verifyFiles = true
    else if (flag === '--help' || flag === '-h') result.help = true
    else if (['--manifest', '--uploads', '--sql', '--report'].includes(flag)) {
      const value = argv[++i]
      if (!value || value.startsWith('--')) fail(`Missing value for ${flag}`)
      result[flag.slice(2)] = value
    } else fail('Unknown option; use --help')
  }
  if (result.prepare && result.verifyFiles) fail('--prepare and --verify-files cannot be combined')
  if (result.prepare && (!result.uploads || !result.sql))
    fail('--prepare requires --uploads ABS and --sql ABS')
  if (result.verifyFiles && !result.uploads) fail('--verify-files requires --uploads ABS')
  if (!result.prepare && result.sql) fail('--sql requires --prepare')
  for (const field of ['uploads', 'sql', 'report']) {
    if (result[field] && !path.isAbsolute(result[field]))
      fail(`--${field} must be an absolute path`)
  }
  result.manifest = path.resolve(result.manifest)
  return result
}

function inside(root, target) {
  const relative = path.relative(root, target)
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith('..' + path.sep) &&
    !path.isAbsolute(relative)
  )
}

function safeRead(root, relative) {
  const filename = path.resolve(root, relative)
  if (!inside(root, filename)) fail('Content path escapes its directory')
  const real = fs.realpathSync(filename)
  if (!inside(fs.realpathSync(root), real) || !fs.statSync(real).isFile())
    fail('Unsafe content symlink or non-file')
  return fs.readFileSync(real)
}

function readManifest(filename) {
  const root = path.dirname(filename)
  const manifest = JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, ''))
  if (
    manifest.version !== 1 ||
    !Array.isArray(manifest.assets) ||
    !manifest.assets.length ||
    !Array.isArray(manifest.articles) ||
    !manifest.articles.length
  )
    fail('Invalid or empty media manifest')
  if (!shaPattern.test(manifest.source_archive_sha256 || ''))
    fail('Invalid source archive checksum')
  const slugs = new Set()
  const articles = manifest.articles
    .map((entry) => {
      if (
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug || '') ||
        entry.slug.length > 160 ||
        slugs.has(entry.slug)
      )
        fail('Invalid or duplicate article slug')
      slugs.add(entry.slug)
      if (
        entry.file !== `posts/${entry.slug}.md` ||
        !shaPattern.test(entry.previous_content_sha256 || '') ||
        !shaPattern.test(entry.content_sha256 || '')
      )
        fail(`Invalid article mapping: ${entry.slug}`)
      const content = normalize(safeRead(root, entry.file).toString('utf8'))
      if (digest(content) !== entry.content_sha256) fail(`Article checksum differs: ${entry.slug}`)
      return { ...entry, content }
    })
    .sort((a, b) => a.slug.localeCompare(b.slug))
  const paths = new Set()
  const assets = manifest.assets
    .map((entry) => {
      if (
        !shaPattern.test(entry.sha256 || '') ||
        entry.path !== `images/${entry.sha256}.png` ||
        entry.file !== `media/${entry.sha256}.png` ||
        paths.has(entry.path)
      )
        fail('Invalid or duplicate media path')
      paths.add(entry.path)
      if (!slugs.has(entry.article_slug)) fail('Media asset has no reviewed article owner')
      if (
        entry.mime !== 'image/png' ||
        !Number.isSafeInteger(entry.size_bytes) ||
        entry.size_bytes <= 0 ||
        entry.size_bytes > 6291456 ||
        !Number.isInteger(entry.width) ||
        entry.width <= 0 ||
        !Number.isInteger(entry.height) ||
        entry.height <= 0
      )
        fail('Invalid image metadata')
      const bytes = safeRead(root, entry.file)
      if (
        bytes.length !== entry.size_bytes ||
        digest(bytes) !== entry.sha256 ||
        bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
        bytes.length < 24 ||
        bytes.readUInt32BE(16) !== entry.width ||
        bytes.readUInt32BE(20) !== entry.height
      )
        fail(`Image checksum, PNG signature or dimensions differ: ${entry.path}`)
      const article = articles.find((article) => article.slug === entry.article_slug)
      if (!article.content.includes('/uploads/' + entry.path))
        fail(`Article does not reference its archived image: ${entry.article_slug}`)
      return { ...entry, bytes }
    })
    .sort((a, b) => a.path.localeCompare(b.path))
  return { manifest, articles, assets }
}

// Hex literals preserve UTF-8 and newlines without SQL string escaping.
const binary = (bytes) => `X'${Buffer.from(bytes).toString('hex')}'`
const utf8 = (text) => `CONVERT(${binary(text)} USING utf8mb4)`

function repairSql({ manifest, articles, assets }) {
  const procedure = 'devlog_archive_media_' + digest(JSON.stringify(manifest)).slice(0, 16)
  const ownerIndex = new Map(articles.map((article, index) => [article.slug, index]))
  const lines = [
    '-- Generated offline. Back up the target database and uploads before executing.',
    '-- Requires database/08_media_backups.sql. No account, tag, comment or publication metadata is rewritten.',
    'SET NAMES utf8mb4;',
    'DELIMITER $$',
    `DROP PROCEDURE IF EXISTS ${procedure}$$`,
    `CREATE PROCEDURE ${procedure}()`,
    'BEGIN',
    '  DECLARE v_asset_id BIGINT DEFAULT NULL;',
    '  DECLARE v_owner BIGINT DEFAULT NULL;',
    '  DECLARE v_size BIGINT DEFAULT NULL;',
    '  DECLARE v_mime VARCHAR(120) DEFAULT NULL;',
    '  DECLARE v_backup_sha VARCHAR(64) DEFAULT NULL;',
    '  DECLARE v_data_sha VARCHAR(64) DEFAULT NULL;',
    '  DECLARE v_data_size BIGINT DEFAULT NULL;',
    ...articles.flatMap((article, index) => [
      `  DECLARE v_article_${index} BIGINT DEFAULT NULL;`,
      `  DECLARE v_owner_${index} BIGINT DEFAULT NULL;`,
      `  DECLARE v_hash_${index} VARCHAR(64) DEFAULT NULL;`,
      `  DECLARE v_status_${index} VARCHAR(20) DEFAULT NULL;`,
    ]),
    '  DECLARE EXIT HANDLER FOR SQLEXCEPTION',
    '  BEGIN',
    '    ROLLBACK;',
    '    RESIGNAL;',
    '  END;',
    '  START TRANSACTION;',
  ]
  for (const [index, article] of articles.entries()) {
    lines.push(
      `  SELECT id,user_id,SHA2(content,256),status INTO v_article_${index},v_owner_${index},v_hash_${index},v_status_${index}`,
      `    FROM articles WHERE slug=${utf8(article.slug)} AND deleted=0 FOR UPDATE;`,
      `  IF v_article_${index} IS NULL OR v_owner_${index} IS NULL OR v_status_${index}<>'published' THEN`,
      `    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Reviewed published article missing or invalid (${index})';`,
      '  END IF;',
      `  IF v_hash_${index} NOT IN ('${article.previous_content_sha256}','${article.content_sha256}') THEN`,
      `    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Article content changed since review (${index})';`,
      '  END IF;',
    )
  }
  for (const [index, asset] of assets.entries()) {
    const owner = `v_owner_${ownerIndex.get(asset.article_slug)}`
    const pathname = utf8(asset.path)
    lines.push(
      `  -- Asset ${index}: ${asset.sha256} (${asset.size_bytes} bytes)`,
      '  SET v_asset_id=NULL, v_owner=NULL, v_size=NULL, v_mime=NULL;',
      `  SELECT id,user_id,size_bytes,mime INTO v_asset_id,v_owner,v_size,v_mime FROM media_assets WHERE path=${pathname} FOR UPDATE;`,
      '  IF v_asset_id IS NULL THEN',
      '    INSERT INTO media_assets(user_id,path,original_name,mime,size_bytes)',
      `      VALUES(${owner},${pathname},${utf8(path.posix.basename(asset.path))},'image/png',${asset.size_bytes});`,
      '    SET v_asset_id=LAST_INSERT_ID();',
      `  ELSEIF NOT (v_owner <=> ${owner}) OR NOT (v_size <=> ${asset.size_bytes}) OR NOT (v_mime <=> 'image/png') THEN`,
      `    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Existing media metadata differs (${index})';`,
      '  END IF;',
      '  SET v_backup_sha=NULL, v_data_sha=NULL, v_data_size=NULL;',
      '  SELECT sha256,SHA2(data,256),OCTET_LENGTH(data) INTO v_backup_sha,v_data_sha,v_data_size',
      '    FROM media_asset_backups WHERE asset_id=v_asset_id FOR UPDATE;',
      '  IF v_backup_sha IS NULL THEN',
      `    INSERT INTO media_asset_backups(asset_id,sha256,data) VALUES(v_asset_id,'${asset.sha256}',${binary(asset.bytes)});`,
      `  ELSEIF NOT (v_backup_sha <=> '${asset.sha256}') OR NOT (v_data_sha <=> '${asset.sha256}') OR NOT (v_data_size <=> ${asset.size_bytes}) THEN`,
      `    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Existing image backup differs (${index})';`,
      '  END IF;',
    )
  }
  for (const [index, article] of articles.entries()) {
    lines.push(
      `  UPDATE articles SET content=${utf8(article.content)}`,
      `    WHERE id=v_article_${index} AND SHA2(content,256)='${article.previous_content_sha256}' AND SHA2(content,256)<>'${article.content_sha256}';`,
    )
  }
  lines.push(
    '  COMMIT;',
    'END$$',
    `CALL ${procedure}()$$`,
    `DROP PROCEDURE ${procedure}$$`,
    'DELIMITER ;',
    '',
  )
  return lines.join('\n')
}

function safeUploads(root, assets, verifyOnly) {
  const absolute = path.resolve(root)
  if (!fs.existsSync(absolute)) {
    if (verifyOnly) fail('Uploads directory does not exist')
    fs.mkdirSync(absolute, { recursive: true })
  }
  if (!fs.lstatSync(absolute).isDirectory() || fs.lstatSync(absolute).isSymbolicLink())
    fail('Uploads root must be a real directory')
  const realRoot = fs.realpathSync(absolute)
  const dir = path.join(absolute, 'images')
  if (fs.existsSync(dir)) {
    if (
      !fs.lstatSync(dir).isDirectory() ||
      fs.lstatSync(dir).isSymbolicLink() ||
      !inside(realRoot, fs.realpathSync(dir))
    )
      fail('Unsafe images directory')
  } else if (verifyOnly) fail('Images directory does not exist')
  const plans = assets.map((asset) => {
    const target = path.resolve(absolute, asset.path)
    if (!inside(absolute, target)) fail('Media destination escapes upload root')
    if (fs.existsSync(target)) {
      if (
        !fs.lstatSync(target).isFile() ||
        fs.lstatSync(target).isSymbolicLink() ||
        !inside(realRoot, fs.realpathSync(target))
      )
        fail('Unsafe media destination')
      if (digest(fs.readFileSync(target)) !== asset.sha256)
        fail(`Existing media destination differs: ${asset.path}`)
      return { asset, target, exists: true }
    }
    if (verifyOnly) fail(`Media file missing: ${asset.path}`)
    return { asset, target, exists: false }
  })
  // Check every target before copying any new file.
  if (!verifyOnly) {
    fs.mkdirSync(dir, { recursive: true })
    for (const plan of plans) {
      if (!plan.exists) fs.writeFileSync(plan.target, plan.asset.bytes, { flag: 'wx' })
      if (digest(fs.readFileSync(plan.target)) !== plan.asset.sha256)
        fail('Copied media checksum differs')
    }
  }
  return {
    copied: plans.filter((item) => !item.exists).length,
    existing: plans.filter((item) => item.exists).length,
  }
}

function main(argv = process.argv.slice(2)) {
  const opts = options(argv)
  if (opts.help) {
    process.stdout.write(
      'Usage: node tools/archive-article-media.cjs [--manifest ABS] [--report ABS]\n       node tools/archive-article-media.cjs --prepare --uploads ABS --sql ABS [--manifest ABS] [--report ABS]\n       node tools/archive-article-media.cjs --verify-files --uploads ABS [--manifest ABS]\n\nDefault: validate local sources and print a plan. No network or database access.\nPrepare: copy hash-checked PNG files and create an idempotent SQL repair script.\nBack up the target database and uploads before executing the generated SQL separately.\n',
    )
    return
  }
  const data = readManifest(opts.manifest)
  for (const filename of [opts.sql, opts.report].filter(Boolean)) {
    if (inside(path.dirname(opts.manifest), filename) || path.resolve(filename) === opts.manifest)
      fail('Generated outputs must be outside the content directory')
    if (fs.existsSync(filename) && fs.lstatSync(filename).isSymbolicLink())
      fail('Generated output must not be a symbolic link')
  }
  if (opts.sql && opts.report && path.resolve(opts.sql) === path.resolve(opts.report))
    fail('SQL and report destinations must differ')
  const report = {
    mode: opts.prepare ? 'prepare' : opts.verifyFiles ? 'verify-files' : 'plan',
    articles: data.articles.map((article) => ({
      slug: article.slug,
      previous_content_sha256: article.previous_content_sha256,
      content_sha256: article.content_sha256,
    })),
    assets: data.assets.map((asset) => ({
      path: asset.path,
      sha256: asset.sha256,
      size_bytes: asset.size_bytes,
      article_slug: asset.article_slug,
    })),
    total_bytes: data.assets.reduce((sum, asset) => sum + asset.size_bytes, 0),
    database_writes: 0,
  }
  if (opts.prepare) {
    const sql = repairSql(data)
    if (fs.existsSync(opts.sql) && fs.readFileSync(opts.sql, 'utf8') !== sql)
      fail('SQL output already exists with different content')
    report.files = safeUploads(opts.uploads, data.assets, false)
    fs.mkdirSync(path.dirname(opts.sql), { recursive: true })
    if (!fs.existsSync(opts.sql)) fs.writeFileSync(opts.sql, sql, { flag: 'wx' })
    report.sql_file = opts.sql
    report.sql_sha256 = digest(sql)
  } else if (opts.verifyFiles) report.files = safeUploads(opts.uploads, data.assets, true)
  const output = JSON.stringify(report, null, 2) + '\n'
  if (opts.report) {
    fs.mkdirSync(path.dirname(opts.report), { recursive: true })
    fs.writeFileSync(opts.report, output)
  }
  process.stdout.write(output)
  return report
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
module.exports = { main, readManifest, repairSql, safeUploads }
