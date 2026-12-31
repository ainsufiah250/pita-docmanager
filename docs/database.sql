-- AI-Powered Document Management System: database design (PostgreSQL 16)
-- Matches the ERD and the data dictionary in Chapter 3 of the SDD.

CREATE TABLE app_users (
  id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name                 VARCHAR(100) NOT NULL,
  email                VARCHAR(150) NOT NULL UNIQUE,
  password_hash        VARCHAR(100) NOT NULL,
  role                 VARCHAR(20)  NOT NULL CHECK (role IN ('STAFF', 'ADMIN')),
  active               BOOLEAN      NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at        TIMESTAMP
);

CREATE TABLE categories (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(40) NOT NULL UNIQUE,
  created_by_ai BOOLEAN     NOT NULL DEFAULT FALSE
);

CREATE TABLE projects (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE
);

CREATE TABLE documents (
  id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id         BIGINT REFERENCES projects (id),
  category_id        BIGINT NOT NULL REFERENCES categories (id),
  uploaded_by        BIGINT NOT NULL REFERENCES app_users (id),
  edited_by          BIGINT REFERENCES app_users (id),
  original_file_name VARCHAR(255) NOT NULL,
  stored_file_name   VARCHAR(255) NOT NULL UNIQUE,
  content_type       VARCHAR(100) NOT NULL
                     CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  content_hash       CHAR(64)     NOT NULL,
  project_year       INTEGER      CHECK (project_year BETWEEN 1950 AND 2100),
  status             VARCHAR(20)  NOT NULL
                     CHECK (status IN ('AUTO_ACCEPTED', 'NEEDS_REVIEW', 'CONFIRMED')),
  uploaded_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  edited_at          TIMESTAMP,
  CHECK (status <> 'AUTO_ACCEPTED' OR project_year IS NOT NULL)
);

CREATE TABLE ai_results (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  ai_year     INTEGER,
  ai_category VARCHAR(40),
  year_proof  VARCHAR(300),
  year_page   INTEGER CHECK (year_page > 0),
  year_reason VARCHAR(1200),
  confidence  NUMERIC(3, 2) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  summary     VARCHAR(1500),
  source      VARCHAR(300)  NOT NULL,
  read_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE main_points (
  ai_result_id BIGINT   NOT NULL REFERENCES ai_results (id) ON DELETE CASCADE,
  point_no     SMALLINT NOT NULL CHECK (point_no BETWEEN 1 AND 6),
  point_text   VARCHAR(500) NOT NULL,
  PRIMARY KEY (ai_result_id, point_no)
);

CREATE TABLE tags (
  id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE document_tags (
  document_id BIGINT NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  tag_id      BIGINT NOT NULL REFERENCES tags (id),
  PRIMARY KEY (document_id, tag_id)
);

-- The Records Agent: its checks, its activity log and its recommendations
CREATE TABLE agent_runs (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_by      VARCHAR(20) NOT NULL CHECK (started_by IN ('SCHEDULE', 'UPLOAD', 'MANUAL')),
  status          VARCHAR(20) NOT NULL CHECK (status IN ('RUNNING', 'DONE', 'FAILED')),
  ai_used         BOOLEAN     NOT NULL DEFAULT FALSE,
  records_checked INTEGER     NOT NULL DEFAULT 0 CHECK (records_checked >= 0),
  started_at      TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at     TIMESTAMP,
  briefing        VARCHAR(2000)
);

CREATE TABLE agent_actions (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id      BIGINT NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
  document_id BIGINT REFERENCES documents (id) ON DELETE SET NULL,
  undone_by   BIGINT REFERENCES app_users (id),
  action_type VARCHAR(20)   NOT NULL
              CHECK (action_type IN ('LOOK', 'FIX_NAME', 'READ_AGAIN', 'RECOMMEND', 'SKIP', 'CLOSE', 'PROBLEM')),
  details     VARCHAR(1000) NOT NULL,
  old_value   VARCHAR(255),
  new_value   VARCHAR(255),
  done_at     TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  undone_at   TIMESTAMP,
  CHECK ((undone_by IS NULL) = (undone_at IS NULL))
);

CREATE TABLE recommendations (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id        BIGINT NOT NULL REFERENCES agent_runs (id),
  decided_by    BIGINT REFERENCES app_users (id),
  problem_type  VARCHAR(30)   NOT NULL
                CHECK (problem_type IN ('MISSING_REPORT', 'YEAR_CONFLICT', 'DUPLICATE', 'SAME_CATEGORY', 'WAITING_REVIEW')),
  problem_key   VARCHAR(600)  NOT NULL,
  records_state CHAR(64)      NOT NULL,
  title         VARCHAR(400)  NOT NULL,
  reason        VARCHAR(1200) NOT NULL,
  proof         VARCHAR(1200) NOT NULL,
  old_value     VARCHAR(255),
  new_value     VARCHAR(255),
  found_by      VARCHAR(10)   NOT NULL CHECK (found_by IN ('RULE', 'AI')),
  status        VARCHAR(20)   NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN', 'APPROVED', 'REJECTED', 'CLOSED', 'OUT_OF_DATE')),
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at    TIMESTAMP,
  decision_note VARCHAR(300),
  CHECK (status NOT IN ('APPROVED', 'REJECTED') OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);

CREATE TABLE recommendation_documents (
  recommendation_id BIGINT  NOT NULL REFERENCES recommendations (id) ON DELETE CASCADE,
  document_id       BIGINT  NOT NULL REFERENCES documents (id) ON DELETE CASCADE,
  is_target         BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (recommendation_id, document_id)
);

-- Indexes for search, the timeline and the duplicate check
CREATE INDEX idx_documents_year     ON documents (project_year);
CREATE INDEX idx_documents_status   ON documents (status);
CREATE INDEX idx_documents_category ON documents (category_id);
CREATE INDEX idx_documents_hash     ON documents (content_hash);
CREATE INDEX idx_ai_results_doc     ON ai_results (document_id);
CREATE INDEX idx_actions_run         ON agent_actions (run_id);
-- The same problem can be open only one time
CREATE UNIQUE INDEX idx_one_open_problem ON recommendations (problem_key) WHERE status = 'OPEN';

-- First categories of a new system
INSERT INTO categories (name) VALUES
  ('Proposal'), ('Progress Report'), ('Final Report'),
  ('Letter or Memo'), ('Financial Document'), ('Other');
