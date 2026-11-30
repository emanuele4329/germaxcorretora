CREATE TABLE IF NOT EXISTS users(
    id serial PRIMARY KEY,
    name text NOT NULL,
    email text UNIQUE NOT NULL,
    password text NOT NULL,
    role text NOT NULL DEFAULT 'client'
);
CREATE TABLE IF NOT EXISTS requests(
    id serial PRIMARY KEY,
    user_id int REFERENCES users(id),
    kind text NOT NULL,
    category text NOT NULL,
    description text NOT NULL,
    status text NOT NULL DEFAULT 'Recebido',
    created_at timestamptz DEFAULT now(),
    response text DEFAULT '',
    assigned text DEFAULT ''
);
CREATE TABLE IF NOT EXISTS reviews(
    id serial PRIMARY KEY,
    user_id int REFERENCES users(id),
    rating int CHECK(rating BETWEEN 1 AND 5),
    comment text NOT NULL,
    approved boolean DEFAULT false,
    created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL
);
