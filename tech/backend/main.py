import os
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

app = FastAPI(title="Стройтехника")
secret = os.getenv("JWT_SECRET") or secrets.token_hex(32)
bearer = HTTPBearer(auto_error=False)
database = Path(__file__).with_name("rental.db")


class Login(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=100)


class Token(BaseModel):
    access_token: str


class Machine(BaseModel):
    id: int
    name: str
    category: str
    specs: str
    description: str
    price: int


class OrderInput(BaseModel):
    machine_id: int
    shifts: int = Field(ge=1, le=30)


class Order(OrderInput):
    id: int
    name: str
    total: int


def connect():
    db = sqlite3.connect(database)
    db.row_factory = sqlite3.Row
    return db


with closing(connect()) as db, db:
    db.executescript("""
        CREATE TABLE IF NOT EXISTS machines (
            id INTEGER PRIMARY KEY, name TEXT, category TEXT, specs TEXT,
            description TEXT, price INTEGER
        );
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY, username TEXT, machine_id INTEGER,
            shifts INTEGER, name TEXT, total INTEGER
        );
    """)
    db.executemany("INSERT OR IGNORE INTO machines VALUES (?,?,?,?,?,?)", [
        (1, "КамАЗ 65117", "Манипулятор", "КМУ 7 т · борт 10 т",
         "Доставит кирпич, блоки и пиломатериалы. Водитель разгрузит машину на площадке.", 24000),
        (2, "Галичанин", "Автокран", "32 т · стрела 31 м",
         "Для монтажа перекрытий и подъёма металлоконструкций на высоту.", 32000),
        (3, "JCB 3CX", "Экскаватор-погрузчик", "Ковш 1 м³ · глубина 4,2 м",
         "Подойдёт для рытья траншей, обратной засыпки и погрузки грунта.", 19500),
        (4, "New Holland B90B", "Экскаватор-погрузчик", "Ковш 1,1 м³ · полный привод",
         "Для планировки участка, уборки снега и перемещения сыпучих материалов.", 20000)
    ])


@app.post("/api/login")
def login(data: Login) -> Token:
    if data.username != "demo" or data.password != "demo123":
        raise HTTPException(401, "Неверный логин или пароль")
    expires = datetime.now(timezone.utc) + timedelta(hours=2)
    token = jwt.encode({"sub": data.username, "exp": expires}, secret, algorithm="HS256")
    return Token(access_token=token)


def current_user(auth: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    if auth:
        try:
            return jwt.decode(auth.credentials, secret, algorithms=["HS256"],
                              options={"require": ["sub", "exp"]})["sub"]
        except jwt.InvalidTokenError:
            pass
    raise HTTPException(401, "Войдите снова")


@app.get("/api/machines")
def machines() -> list[Machine]:
    with closing(connect()) as db:
        return [Machine(**row) for row in db.execute("SELECT * FROM machines ORDER BY id")]


@app.get("/api/machines/{machine_id}")
def machine(machine_id: int) -> Machine:
    with closing(connect()) as db:
        row = db.execute("SELECT * FROM machines WHERE id=?", (machine_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Техника не найдена")
    return Machine(**row)


@app.get("/api/orders")
def orders(user: str = Depends(current_user)) -> list[Order]:
    with closing(connect()) as db:
        rows = db.execute("SELECT * FROM orders WHERE username=? ORDER BY id DESC", (user,))
        return [Order(**row) for row in rows]


@app.post("/api/orders", status_code=201)
def create_order(data: OrderInput, user: str = Depends(current_user)) -> Order:
    item = machine(data.machine_id)
    total = item.price * data.shifts
    with closing(connect()) as db, db:
        cursor = db.execute(
            "INSERT INTO orders(username,machine_id,shifts,name,total) VALUES (?,?,?,?,?)",
            (user, item.id, data.shifts, item.name, total))
        return Order(id=cursor.lastrowid, name=item.name, total=total, **data.model_dump())
