USE deepseek_chat;

ALTER TABLE messages
  ADD COLUMN reasoning MEDIUMTEXT NULL AFTER content;
