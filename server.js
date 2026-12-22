const express = require('express');
const initSqlJs = require('sql.js');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DB_FILE = './library.db';
let db;

function dbAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function dbGet(sql, params = []) {
  const rows = dbAll(sql, params);
  return rows[0];
}

function dbRun(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

async function initDatabase() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_FILE)) {
    const filebuffer = fs.readFileSync(DB_FILE);
    db = new SQL.Database(filebuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS librarian (
      librarian_id TEXT PRIMARY KEY,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS categories (
      category_id TEXT PRIMARY KEY,
      category_name TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS books (
      book_id TEXT PRIMARY KEY,
      isbn TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      edition TEXT,
      publication_year INTEGER,
      category_id TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories(category_id)
    );
    CREATE TABLE IF NOT EXISTS book_copies (
      copy_id TEXT PRIMARY KEY,
      book_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Available' CHECK(status IN ('Available','Borrowed','Damaged')),
      FOREIGN KEY (book_id) REFERENCES books(book_id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS members (
      member_id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      phone TEXT,
      email TEXT UNIQUE,
      registration_date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS transactions (
      borrowing_id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      copy_id TEXT NOT NULL,
      librarian_id TEXT NOT NULL,
      borrowing_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      FOREIGN KEY (member_id) REFERENCES members(member_id),
      FOREIGN KEY (copy_id) REFERENCES book_copies(copy_id),
      FOREIGN KEY (librarian_id) REFERENCES librarian(librarian_id)
    );
  `);

  const libCount = dbGet("SELECT COUNT(*) as c FROM librarian");
  if (!libCount || libCount.c === 0) {
    dbRun("INSERT INTO librarian VALUES ('L-01', 'Mrs. Mona Adel')");

    [
      ['C-01', 'Computer Science'],
      ['C-02', 'Artificial Intelligence'],
      ['C-03', 'Software Engineering']
    ].forEach(c => dbRun("INSERT INTO categories VALUES (?,?)", c));

    [
      ['B-001', '978-0132350884', 'Clean Code', '1st', 2008, 'C-03'],
      ['B-002', '978-0262033848', 'Introduction to Algorithms', '3rd', 2009, 'C-01'],
      ['B-003', '978-0201633610', 'Design Patterns', '1st', 1994, 'C-03'],
      ['B-004', '978-0135957059', 'The Pragmatic Programmer', '2nd', 2019, 'C-03'],
      ['B-005', '978-0134610993', 'Artificial Intelligence', '3rd', 2020, 'C-02']
    ].forEach(b => dbRun("INSERT INTO books VALUES (?,?,?,?,?,?)", b));

    [
      ['CP-001', 'B-001', 'Available'],
      ['CP-002', 'B-001', 'Borrowed'],
      ['CP-003', 'B-002', 'Borrowed'],
      ['CP-004', 'B-003', 'Available'],
      ['CP-005', 'B-004', 'Available'],
      ['CP-006', 'B-005', 'Borrowed'],
      ['CP-007', 'B-005', 'Damaged']
    ].forEach(c => dbRun("INSERT INTO book_copies VALUES (?,?,?)", c));

    [
      ['M-01', 'Nour', 'Hassan', '+20 123 456 789', 'nour@uni.edu', '2025-09-01'],
      ['M-02', 'Ahmed', 'Ali', '+20 122 987 654', 'ahmed@uni.edu', '2025-09-15'],
      ['M-03', 'Sarah', 'Ibrahim', '+20 111 222 333', 'sarah@uni.edu', '2025-10-01']
    ].forEach(m => dbRun("INSERT INTO members VALUES (?,?,?,?,?,?)", m));

    [
      ['T-101', 'M-01', 'CP-001', 'L-01', '2026-12-01', '2026-12-15', '2026-12-05'],
      ['T-102', 'M-02', 'CP-003', 'L-01', '2026-12-10', '2026-12-24', null],
      ['T-103', 'M-03', 'CP-004', 'L-01', '2026-12-12', '2026-12-26', '2026-12-14'],
      ['T-104', 'M-02', 'CP-006', 'L-01', '2026-12-15', '2026-12-29', null]
    ].forEach(t => dbRun("INSERT INTO transactions VALUES (?,?,?,?,?,?,?)", t));

    saveDb();
    console.log('✅ Seed data inserted');
  } else {
    console.log('📂 Existing database loaded');
  }

  const PORT = 3000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
}

function deriveBookStatus(copies) {
  if (copies.length === 0) return 'No Copies';
  if (copies.some(c => c.status === 'Available')) return 'Available';
  if (copies.some(c => c.status === 'Borrowed')) return 'Borrowed';
  return 'Damaged';
}

app.get('/api/dashboard', (req, res) => {
  try {
    const totalBooks = dbGet("SELECT COUNT(*) as c FROM books").c;
    const availableCopies = dbGet("SELECT COUNT(*) as c FROM book_copies WHERE status='Available'").c;
    const borrowedCopies = dbGet("SELECT COUNT(*) as c FROM book_copies WHERE status='Borrowed'").c;
    const totalMembers = dbGet("SELECT COUNT(*) as c FROM members").c;
    res.json({ totalBooks, availableCopies, borrowedCopies, totalMembers });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/categories', (req, res) => {
  res.json(dbAll("SELECT * FROM categories"));
});

app.get('/api/books', (req, res) => {
  try {
    const books = dbAll(`
      SELECT b.*, c.category_name
      FROM books b
      LEFT JOIN categories c ON b.category_id = c.category_id
      ORDER BY b.book_id
    `);
    const copies = dbAll("SELECT * FROM book_copies");
    const result = books.map(b => {
      const bc = copies.filter(c => c.book_id === b.book_id);
      return {
        ...b,
        copies: bc,
        totalCopies: bc.length,
        availableCopies: bc.filter(c => c.status === 'Available').length,
        status: deriveBookStatus(bc)
      };
    });
    res.json(result);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/books', (req, res) => {
  const { book_id, isbn, title, edition, publication_year, category_id } = req.body;
  if (!book_id || !isbn || !title || !category_id)
    return res.status(400).json({ error: 'Missing fields' });
  try {
    dbRun("INSERT INTO books VALUES (?,?,?,?,?,?)",
      [book_id, isbn, title, edition || '', publication_year || null, category_id]);
    res.json({ book_id, isbn, title });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/books/:id', (req, res) => {
  const copies = dbGet("SELECT COUNT(*) as c FROM book_copies WHERE book_id=?", [req.params.id]);
  if (copies.c > 0)
    return res.status(400).json({ error: 'Book has copies - delete copies first' });
  try {
    dbRun("DELETE FROM books WHERE book_id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/copies', (req, res) => {
  res.json(dbAll(`
    SELECT bc.*, b.title FROM book_copies bc
    JOIN books b ON bc.book_id = b.book_id
    ORDER BY bc.copy_id
  `));
});

app.post('/api/copies', (req, res) => {
  const { copy_id, book_id, status } = req.body;
  if (!copy_id || !book_id) return res.status(400).json({ error: 'Missing fields' });
  try {
    dbRun("INSERT INTO book_copies VALUES (?,?,?)",
      [copy_id, book_id, status || 'Available']);
    res.json({ copy_id, book_id, status: status || 'Available' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.put('/api/copies/:id/status', (req, res) => {
  const { status } = req.body;
  if (!['Available', 'Damaged'].includes(status))
    return res.status(400).json({ error: 'Invalid status' });
  const c = dbGet("SELECT * FROM book_copies WHERE copy_id=?", [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Copy not found' });
  if (c.status === 'Borrowed')
    return res.status(400).json({ error: 'Cannot modify a borrowed copy' });
  dbRun("UPDATE book_copies SET status=? WHERE copy_id=?", [status, req.params.id]);
  res.json({ ok: true });
});

app.delete('/api/copies/:id', (req, res) => {
  const c = dbGet("SELECT * FROM book_copies WHERE copy_id=?", [req.params.id]);
  if (!c) return res.status(404).json({ error: 'Copy not found' });
  if (c.status === 'Borrowed')
    return res.status(400).json({ error: 'Cannot delete a borrowed copy' });
  dbRun("DELETE FROM book_copies WHERE copy_id=?", [req.params.id]);
  res.json({ ok: true });
});

app.get('/api/members', (req, res) => {
  res.json(dbAll("SELECT * FROM members ORDER BY member_id"));
});

app.post('/api/members', (req, res) => {
  const { member_id, first_name, last_name, phone, email, registration_date } = req.body;
  if (!member_id || !first_name || !last_name)
    return res.status(400).json({ error: 'Missing fields' });
  try {
    dbRun("INSERT INTO members VALUES (?,?,?,?,?,?)",
      [member_id, first_name, last_name, phone || '', email || '',
       registration_date || new Date().toISOString().slice(0, 10)]);
    res.json({ member_id, first_name, last_name });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/members/:id', (req, res) => {
  const active = dbGet(`SELECT COUNT(*) as c FROM transactions
                        WHERE member_id=? AND return_date IS NULL`, [req.params.id]);
  if (active.c > 0)
    return res.status(400).json({ error: 'Member has active borrowing' });
  try {
    dbRun("DELETE FROM members WHERE member_id=?", [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/transactions', (req, res) => {
  res.json(dbAll(`
    SELECT t.*,
           m.first_name || ' ' || m.last_name AS member_name,
           b.title AS book_title,
           bc.book_id,
           l.name AS librarian_name,
           CASE WHEN t.return_date IS NULL THEN 'Borrowed' ELSE 'Returned' END AS status
    FROM transactions t
    JOIN members m ON t.member_id = m.member_id
    JOIN book_copies bc ON t.copy_id = bc.copy_id
    JOIN books b ON bc.book_id = b.book_id
    JOIN librarian l ON t.librarian_id = l.librarian_id
    ORDER BY t.borrowing_id
  `));
});

app.post('/api/transactions/borrow', (req, res) => {
  const { member_id, copy_id, librarian_id, borrowing_date, due_date } = req.body;
  if (!member_id || !copy_id || !librarian_id || !borrowing_date || !due_date)
    return res.status(400).json({ error: 'Missing fields' });

  const m = dbGet("SELECT * FROM members WHERE member_id=?", [member_id]);
  if (!m) return res.status(400).json({ error: 'Member not found' });

  const c = dbGet("SELECT * FROM book_copies WHERE copy_id=?", [copy_id]);
  if (!c) return res.status(400).json({ error: 'Copy not found' });
  if (c.status === 'Damaged')
    return res.status(400).json({ error: 'Copy is damaged' });
  if (c.status === 'Borrowed')
    return res.status(400).json({ error: 'Copy already borrowed' });

  const active = dbGet("SELECT COUNT(*) as c FROM transactions WHERE copy_id=? AND return_date IS NULL", [copy_id]);
  if (active.c > 0)
    return res.status(400).json({ error: 'Copy has active borrowing' });

  const count = dbGet("SELECT COUNT(*) as c FROM transactions").c;
  const newId = 'T-' + (100 + count + 1);

  try {
    dbRun("INSERT INTO transactions VALUES (?,?,?,?,?,?,NULL)",
      [newId, member_id, copy_id, librarian_id, borrowing_date, due_date]);
    dbRun("UPDATE book_copies SET status='Borrowed' WHERE copy_id=?", [copy_id]);
    res.json({ borrowing_id: newId, message: 'Borrowed successfully' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/transactions/return', (req, res) => {
  const { borrowing_id, return_date } = req.body;
  if (!borrowing_id || !return_date)
    return res.status(400).json({ error: 'Missing fields' });

  const tx = dbGet("SELECT * FROM transactions WHERE borrowing_id=? AND return_date IS NULL", [borrowing_id]);
  if (!tx) return res.status(400).json({ error: 'No active transaction' });

  const c = dbGet("SELECT * FROM book_copies WHERE copy_id=?", [tx.copy_id]);
  if (c && c.status === 'Damaged')
    return res.status(400).json({ error: 'Copy is damaged' });

  try {
    dbRun("UPDATE transactions SET return_date=? WHERE borrowing_id=?", [return_date, borrowing_id]);
    dbRun("UPDATE book_copies SET status='Available' WHERE copy_id=?", [tx.copy_id]);
    res.json({ ok: true, message: 'Returned successfully' });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public/index.html'));
});

initDatabase().catch(err => {
  console.error('❌ Failed to init DB:', err);
});