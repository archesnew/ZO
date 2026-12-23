CREATE TABLE IF NOT EXISTS city_burials (
  epoch INTEGER NOT NULL,
  person_id INTEGER NOT NULL,
  ground INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  buried INTEGER NOT NULL,
  body TEXT NOT NULL,
  PRIMARY KEY (epoch, person_id),
  UNIQUE (epoch, ground, slot)
);

CREATE TRIGGER IF NOT EXISTS archive_city_burials AFTER UPDATE OF body ON city_world
BEGIN
  INSERT OR IGNORE INTO city_burials (epoch, person_id, ground, slot, buried, body)
  SELECT json_extract(NEW.body, '$.epoch'), json_extract(value, '$.id'),
    json_extract(value, '$.ground'), json_extract(value, '$.slot'),
    json_extract(value, '$.buried'), value
  FROM json_each(NEW.body, '$.cemetery.graves');
END;
