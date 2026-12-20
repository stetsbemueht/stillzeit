CREATE TABLE slots(slot TEXT PRIMARY KEY CHECK(slot IN ('A','B')), uid TEXT UNIQUE NOT NULL, invite TEXT UNIQUE, until INTEGER, cred TEXT UNIQUE, pub TEXT, counter INTEGER DEFAULT 0);
INSERT INTO slots(slot,uid) VALUES ('A',lower(hex(randomblob(16)))),('B',lower(hex(randomblob(16))));
CREATE TABLE challenges(id TEXT PRIMARY KEY, challenge TEXT, kind TEXT, invite TEXT, expires INTEGER);
CREATE TABLE sessions(id TEXT PRIMARY KEY, slot TEXT REFERENCES slots, expires INTEGER, fresh INTEGER DEFAULT 0);
CREATE INDEX session_slot ON sessions(slot);
CREATE TABLE limits(id TEXT PRIMARY KEY, n INTEGER, expires INTEGER);
CREATE TABLE vault(k INTEGER PRIMARY KEY CHECK(k=1), pid TEXT, gen INTEGER, meta TEXT, head INTEGER DEFAULT 0);
CREATE TABLE records(id TEXT PRIMARY KEY, rev TEXT, packet TEXT, cursor INTEGER);
CREATE INDEX changes ON records(cursor);
CREATE TABLE receipts(id TEXT PRIMARY KEY, nonce TEXT, digest TEXT, gen INTEGER);
CREATE TABLE transfers(id TEXT PRIMARY KEY, sender TEXT, target TEXT, gen INTEGER, expires INTEGER, packet TEXT);
CREATE TABLE stage(batch TEXT, owner TEXT, id TEXT, rev TEXT, packet TEXT, expires INTEGER, PRIMARY KEY(batch,id));
CREATE INDEX expiry ON stage(expires);
CREATE TRIGGER reset_slot AFTER UPDATE OF cred ON slots WHEN NEW.cred IS NULL BEGIN
 DELETE FROM sessions WHERE slot=NEW.slot;
 DELETE FROM transfers WHERE sender=NEW.slot OR target=NEW.slot;
 DELETE FROM challenges WHERE invite IS NULL OR invite=OLD.invite;
 DELETE FROM stage WHERE owner=NEW.slot;
END;
