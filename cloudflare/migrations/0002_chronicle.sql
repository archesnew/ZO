CREATE TABLE IF NOT EXISTS city_chronicle (
  epoch INTEGER NOT NULL,
  event_id INTEGER NOT NULL,
  day INTEGER NOT NULL,
  event TEXT NOT NULL,
  PRIMARY KEY (epoch, event_id)
);

INSERT OR IGNORE INTO city_chronicle
SELECT json_extract(body, '$.epoch'), json_extract(value, '$.id'), json_extract(value, '$.day'), value
FROM city_world, json_each(body, '$.events') WHERE json_extract(value, '$.actor') <> 'people';

CREATE TRIGGER IF NOT EXISTS archive_city_events AFTER UPDATE OF body ON city_world
BEGIN
  INSERT OR IGNORE INTO city_chronicle
  SELECT json_extract(NEW.body, '$.epoch'), json_extract(value, '$.id'), json_extract(value, '$.day'), value
  FROM json_each(NEW.body, '$.events')
  WHERE json_extract(value, '$.id') > json_extract(OLD.body, '$.eventId')
    AND json_extract(value, '$.actor') <> 'people';
END;
