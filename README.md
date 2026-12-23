# 📖 Library Management System

A full-stack Library Management System built with **Node.js**, **Express**, **SQLite (sql.js)**, and **vanilla HTML/CSS/JavaScript**.

## 🚀 Features

- 📊 **Dashboard** with live statistics
- 📚 **Books** catalog with cover images
- 📋 **Book Copies** inventory (Available / Borrowed / Damaged)
- 👥 **Members** management
- 📤 **Borrow & Return** workflow
- 🕓 **Full Borrowing History**
- 🔒 **Business Rules** validation

## 🗃️ Database Schema

- **librarian** (librarian_id, name)
- **categories** (category_id, category_name)
- **books** (book_id, isbn, title, edition, publication_year, category_id)
- **book_copies** (copy_id, book_id, status)
- **members** (member_id, first_name, last_name, phone, email, registration_date)
- **transactions** (borrowing_id, member_id, copy_id, librarian_id, borrowing_date, due_date, return_date)

## 🛠️ Tech Stack

- Node.js + Express
- SQLite (sql.js)
- HTML5 + CSS3 + Vanilla JS
- REST API

## 📦 Installation

```bash
git clone https://github.com/hajrshhat46-web/Library_System.git
cd Library_System
npm install
npm start
```
## 📸 Screenshots

![Dashboard](Screenshot%202026-12-23%20034620.png)
![Books](Screenshot%202026-12-23%20034704.png)
![Book Copies](Screenshot%202026-12-23%20034731.png)
![History](Screenshot%202026-12-23%20034756.png)
