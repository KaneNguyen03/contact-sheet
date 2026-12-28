CREATE TABLE image_sources (
  image_id TEXT PRIMARY KEY NOT NULL CHECK (
    length(image_id) = 16
    AND image_id NOT GLOB '*[^0-9a-f]*'
  ),
  origin TEXT NOT NULL CHECK (origin = 'open-images-v7'),
  author TEXT NOT NULL CHECK (
    length(trim(author)) BETWEEN 1 AND 200
    AND author NOT GLOB '*[' || char(1) || '-' || char(31) || char(127) || '-' || char(159) || ']*'
    AND author NOT GLOB '*<[A-Za-z/!?]*'
  ),
  author_profile_url TEXT NOT NULL CHECK (
    length(author_profile_url) <= 500
    AND (
      author_profile_url GLOB 'https://?*'
      OR author_profile_url GLOB 'http://?*'
    )
    AND author_profile_url NOT GLOB '*[^!-~]*'
  ),
  landing_url TEXT NOT NULL CHECK (
    length(landing_url) <= 500
    AND (
      landing_url GLOB 'https://?*'
      OR landing_url GLOB 'http://?*'
    )
    AND landing_url NOT GLOB '*[^!-~]*'
  ),
  license_name TEXT NOT NULL,
  license_url TEXT NOT NULL,
  rotation INTEGER NOT NULL CHECK (rotation IN (0, 90, 180, 270)),
  CHECK (
    license_name = 'CC BY 2.0'
    AND license_url = 'https://creativecommons.org/licenses/by/2.0/'
  ),
  CHECK (
    instr(image_id || origin || author || author_profile_url || landing_url || license_name || license_url, char(0)) = 0
  )
) STRICT, WITHOUT ROWID;

CREATE TABLE images (
  position INTEGER PRIMARY KEY CHECK (position > 0),
  id TEXT NOT NULL UNIQUE REFERENCES image_sources (image_id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (
    length(title) <= 300
    AND title NOT GLOB '*[' || char(1) || '-' || char(31) || char(127) || '-' || char(159) || ']*'
    AND title NOT GLOB '*<[A-Za-z/!?]*'
  ),
  caption TEXT NOT NULL CHECK (
    length(trim(caption)) BETWEEN 1 AND 2000
    AND caption NOT GLOB '*[' || char(1) || '-' || char(31) || char(127) || '-' || char(159) || ']*'
    AND caption NOT GLOB '*<[A-Za-z/!?]*'
  ),
  labels TEXT NOT NULL CHECK (
    json_valid(labels)
    AND json_type(labels) = 'array'
    AND json_array_length(labels) BETWEEN 1 AND 200
  ),
  tag TEXT NOT NULL CHECK (
    length(tag) BETWEEN 1 AND 60
    AND tag NOT GLOB '*[' || char(1) || '-' || char(31) || char(127) || '-' || char(159) || ']*'
  ),
  width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1600),
  height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 1600),
  large_sha256 TEXT NOT NULL UNIQUE CHECK (
    length(large_sha256) = 64
    AND large_sha256 NOT GLOB '*[^0-9a-f]*'
  ),
  large_bytes INTEGER NOT NULL CHECK (large_bytes > 0),
  thumb_width INTEGER NOT NULL CHECK (thumb_width BETWEEN 1 AND width),
  thumb_height INTEGER NOT NULL CHECK (thumb_height BETWEEN 1 AND height),
  thumb_sha256 TEXT NOT NULL CHECK (
    length(thumb_sha256) = 64
    AND thumb_sha256 NOT GLOB '*[^0-9a-f]*'
  ),
  thumb_bytes INTEGER NOT NULL CHECK (thumb_bytes > 0),
  CHECK (
    instr(id || title || caption || labels || tag || large_sha256 || thumb_sha256, char(0)) = 0
  )
) STRICT;

CREATE TABLE gallery_filters (
  slug TEXT PRIMARY KEY NOT NULL CHECK (
    length(slug) BETWEEN 1 AND 40
    AND slug NOT GLOB '*[^a-z0-9-]*'
  ),
  name TEXT NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 40),
  label_id TEXT UNIQUE,
  shown_at INTEGER NOT NULL UNIQUE CHECK (shown_at >= 0),
  photo_count INTEGER NOT NULL DEFAULT 0 CHECK (photo_count >= 0),
  CHECK ((slug = 'all') = (label_id IS NULL))
) STRICT, WITHOUT ROWID;

INSERT INTO gallery_filters (slug, name, label_id, shown_at)
VALUES
  ('all', 'All', NULL, 0),
  ('skewer', 'Skewer', '/m/01kfp5', 1),
  ('noodle', 'Noodle', '/m/0mfnf', 2),
  ('dumpling', 'Dumpling', '/m/02cv5l', 3),
  ('taco', 'Taco', '/m/07crc', 4),
  ('banh-mi', 'Bánh mì', '/m/03ht_b', 5),
  ('hot-dog', 'Hot dog', '/m/01b9xk', 6),
  ('pho', 'Pho', '/m/02y17j', 7),
  ('market', 'Market', '/m/09y4pm', 8);

CREATE TABLE image_filters (
  filter TEXT NOT NULL REFERENCES gallery_filters (slug),
  position INTEGER NOT NULL REFERENCES images (position) ON DELETE CASCADE,
  PRIMARY KEY (filter, position)
) STRICT, WITHOUT ROWID;

CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  image_id TEXT NOT NULL REFERENCES images (id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (
    length(trim(body)) BETWEEN 1 AND 2000
    AND body NOT GLOB '*[' || char(1) || '-' || char(9) || char(11) || '-' || char(31) || char(127) || '-' || char(159) || ']*'
  ),
  created_at TEXT NOT NULL CHECK (
    created_at IS strftime('%Y-%m-%dT%H:%M:%SZ', created_at)
  ),
  removed_at TEXT CHECK (
    removed_at IS NULL
    OR (
      removed_at IS strftime('%Y-%m-%dT%H:%M:%SZ', removed_at)
      AND removed_at >= created_at
    )
  ),
  CHECK (instr(body || created_at || coalesce(removed_at, ''), char(0)) = 0)
) STRICT;

CREATE INDEX comments_by_image ON comments (image_id, id);

CREATE VIRTUAL TABLE search_fts USING fts5 (
  title,
  caption,
  comments,
  tokenize = 'porter unicode61 remove_diacritics 2'
);

CREATE TRIGGER images_keep_identity BEFORE UPDATE OF id, position ON images
WHEN NEW.id IS NOT OLD.id OR NEW.position IS NOT OLD.position
BEGIN
  SELECT RAISE(ABORT, 'an image keeps its id and position');
END;

CREATE TRIGGER images_after_insert AFTER INSERT ON images
BEGIN
  INSERT INTO search_fts (rowid, title, caption, comments)
  VALUES (NEW.position, NEW.title, NEW.caption, '');
  INSERT INTO image_filters (filter, position)
  SELECT slug, NEW.position FROM gallery_filters
  WHERE label_id IN (SELECT json_extract(value, '$.id') FROM json_each(NEW.labels));
  UPDATE gallery_filters SET photo_count = photo_count + 1
  WHERE slug = 'all'
    OR label_id IN (SELECT json_extract(value, '$.id') FROM json_each(NEW.labels));
END;

CREATE TRIGGER images_after_delete AFTER DELETE ON images
BEGIN
  DELETE FROM search_fts WHERE rowid = OLD.position;
  DELETE FROM image_filters
  WHERE filter IN (SELECT slug FROM gallery_filters) AND position = OLD.position;
  UPDATE gallery_filters SET photo_count = photo_count - 1
  WHERE slug = 'all'
    OR label_id IN (SELECT json_extract(value, '$.id') FROM json_each(OLD.labels));
END;

CREATE TRIGGER images_after_text AFTER UPDATE OF title, caption ON images
WHEN NEW.title IS NOT OLD.title OR NEW.caption IS NOT OLD.caption
BEGIN
  UPDATE search_fts SET title = NEW.title, caption = NEW.caption
  WHERE rowid = NEW.position;
END;

CREATE TRIGGER images_after_labels AFTER UPDATE OF labels ON images
WHEN NEW.labels IS NOT OLD.labels
BEGIN
  UPDATE gallery_filters SET photo_count = photo_count - 1
  WHERE label_id IN (SELECT json_extract(value, '$.id') FROM json_each(OLD.labels));
  DELETE FROM image_filters
  WHERE filter IN (SELECT slug FROM gallery_filters) AND position = NEW.position;
  INSERT INTO image_filters (filter, position)
  SELECT slug, NEW.position FROM gallery_filters
  WHERE label_id IN (SELECT json_extract(value, '$.id') FROM json_each(NEW.labels));
  UPDATE gallery_filters SET photo_count = photo_count + 1
  WHERE label_id IN (SELECT json_extract(value, '$.id') FROM json_each(NEW.labels));
END;

CREATE TRIGGER comments_after_insert AFTER INSERT ON comments
BEGIN
  UPDATE search_fts SET comments = (
    SELECT coalesce(group_concat(body, char(10)), '') FROM comments
    WHERE image_id = NEW.image_id AND removed_at IS NULL
  )
  WHERE rowid = (SELECT position FROM images WHERE id = NEW.image_id);
END;

CREATE TRIGGER comments_after_update AFTER UPDATE ON comments
BEGIN
  UPDATE search_fts SET comments = (
    SELECT coalesce(group_concat(body, char(10)), '') FROM comments
    WHERE image_id = OLD.image_id AND removed_at IS NULL
  )
  WHERE rowid = (SELECT position FROM images WHERE id = OLD.image_id);
  UPDATE search_fts SET comments = (
    SELECT coalesce(group_concat(body, char(10)), '') FROM comments
    WHERE image_id = NEW.image_id AND removed_at IS NULL
  )
  WHERE rowid = (SELECT position FROM images WHERE id = NEW.image_id);
END;

CREATE TRIGGER comments_after_delete AFTER DELETE ON comments
BEGIN
  UPDATE search_fts SET comments = (
    SELECT coalesce(group_concat(body, char(10)), '') FROM comments
    WHERE image_id = OLD.image_id AND removed_at IS NULL
  )
  WHERE rowid = (SELECT position FROM images WHERE id = OLD.image_id);
END;
