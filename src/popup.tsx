import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  points,
  change,
  type Visit,
  request,
  rub,
  type HistoryPage,
} from "./model";
import "./popup.css";

function Timeline({ row }: { row: Visit }) {
  const history = points(row);
  if (!history.length) return null;
  const delta = change(history, row.price);
  return (
    <details>
      <summary>
        История цен · {history.length}
        {delta && (
          <span className={delta.startsWith("↓") ? "down" : "up"}>{delta}</span>
        )}
      </summary>
      <p>Цены при открытии объявления</p>
      <ol>
        {history
          .slice()
          .reverse()
          .map(({ at, price }, i) => (
            <li key={i}>
              <time dateTime={new Date(at).toISOString()}>
                {new Date(at).toLocaleString("ru-RU", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </time>
              <strong>{rub(price)}</strong>
            </li>
          ))}
      </ol>
    </details>
  );
}

function App() {
  const [query, search] = useState("");
  const [page, go] = useState(0);
  const [history, show] = useState<HistoryPage>();
  const [error, fail] = useState(false);
  const [confirm, ask] = useState(false);
  const [revision, reload] = useState(0);
  useEffect(() => {
    let active = true;
    fail(false);
    request<HistoryPage>({ type: "history", query, offset: page * 30 })
      .then((result) => {
        if (active) show(result);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [page, query, revision]);
  async function clear() {
    try {
      await request({ type: "clear" });
      ask(false);
      search("");
      go(0);
      reload(revision + 1);
    } catch {
      fail(true);
    }
  }
  return (
    <>
      <header>
        <img src="48.png" width="32" height="32" alt="" />
        Avito Lens<small>● На устройстве</small>
      </header>
      <section>
        <h1>
          История <b>{history?.count ?? "…"}</b>
        </h1>
        {error ? (
          <button onClick={() => reload(revision + 1)}>
            Ошибка чтения. Повторить
          </button>
        ) : !history ? (
          <p>Загрузка…</p>
        ) : !history.count ? (
          <>
            <p>
              Откройте объявление на Авито. Оно появится здесь, а в выдаче вы
              увидите отметку «Вы смотрели».
            </p>
            <a
              className="cta"
              href="https://www.avito.ru/"
              target="_blank"
              rel="noreferrer"
            >
              Перейти на Авито ↗
            </a>
          </>
        ) : (
          <>
            <input
              type="search"
              aria-label="Поиск по названию"
              placeholder="Поиск по названию"
              maxLength={240}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
            <div className="list">
              {!history.rows.length && <p>Совпадений нет</p>}
              {history.rows.slice(0, 30).map((row) => (
                <article key={row.id}>
                  <a href={row.url} target="_blank" rel="noreferrer">
                    <strong>{row.title}</strong>
                    <em>{rub(row.price)}</em>
                    <span>
                      {new Date(row.last).toLocaleString("ru-RU", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · Открытий — {row.views}
                    </span>
                    {row.specs.length > 0 && (
                      <span title={row.specs.join("\n")}>
                        {row.specs.join(" · ")}
                      </span>
                    )}
                  </a>
                  <Timeline row={row} />
                </article>
              ))}
            </div>
            <nav>
              {page > 0 && (
                <button onClick={() => go(page - 1)}>← Назад</button>
              )}
              {history.rows.length > 30 && (
                <button onClick={() => go(page + 1)}>Дальше →</button>
              )}
            </nav>
            {confirm ? (
              <footer>
                Удалить просмотры и цены?
                <button onClick={() => ask(false)}>Отмена</button>
                <button onClick={clear}>Удалить</button>
              </footer>
            ) : (
              <footer>
                <button onClick={() => ask(true)}>Очистить историю</button>
              </footer>
            )}
          </>
        )}
      </section>
    </>
  );
}
createRoot(document.querySelector("main")!).render(<App />);
