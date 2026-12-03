-- لو عملتي قاعدة البيانات قبل كده، نفذي السطرين دول مرة واحدة في D1 Console
ALTER TABLE rooms ADD COLUMN max_minutes INTEGER DEFAULT 50;
ALTER TABLE subscribers ADD COLUMN max_minutes INTEGER DEFAULT 0;
ALTER TABLE rooms ADD COLUMN calc_enabled INTEGER DEFAULT 0;
ALTER TABLE subscribers ADD COLUMN calc INTEGER DEFAULT 0;
