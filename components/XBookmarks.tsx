import { useEffect, useState, type FormEvent } from "react";
import { ArrowUpRight, Bookmark, ChevronDown, Plus } from "lucide-react";

export type XBookmark = {
  url: string;
  title: string;
  text: string;
  images: File[];
};

const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];

async function accessBookmarks<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("yasupo-x-bookmarks", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("posts", { keyPath: "url" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("posts", mode);
      const request = action(transaction.objectStore("posts"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? request.error);
    });
  } finally {
    db.close();
  }
}

export function readXBookmarks(): Promise<XBookmark[]> {
  return accessBookmarks("readonly", (store) => store.getAll());
}

export async function removeXBookmark(url: string): Promise<void> {
  await accessBookmarks("readwrite", (store) => store.delete(url));
}

export function XBookmarkForm({
  onSave,
}: {
  onSave: (bookmark: XBookmark) => void;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const link = String(fields.get("url") ?? "").trim();
    const match =
      /^https:\/\/(?:www\.)?(?:x|twitter)\.com\/([\w]{1,15})\/status\/(\d+)\/?(?:[?#].*)?$/i.exec(
        link,
      );
    if (!match) {
      setError("请输入有效的 X 帖子链接。");
      return;
    }
    const title = String(fields.get("title") ?? "").trim();
    if (!title) {
      setError("请输入收藏标题。");
      return;
    }
    const images = fields
      .getAll("images")
      .filter(
        (file): file is File => file instanceof File && Boolean(file.name),
      );
    if (images.some((file) => !file.size || !imageTypes.includes(file.type))) {
      setError("请选择有效的 JPG、PNG、WebP 或 GIF 图片。");
      return;
    }
    const bookmark = {
      url: `https://x.com/${match[1].toLowerCase()}/status/${match[2]}`,
      title,
      text: String(fields.get("text") ?? "").trim(),
      images,
    };
    setError("");
    setSaving(true);
    try {
      await accessBookmarks("readwrite", (store) => store.put(bookmark));
      onSave(bookmark);
      form.reset();
    } catch {
      setError("浏览器无法保存这条收藏。请检查可用存储空间后重试。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="x-bookmark-add">
      <summary className="secondary-button">
        <Plus size={16} /> 添加 X 帖子
      </summary>
      <form
        className="github-bookmark-form"
        aria-label="添加 X 收藏"
        onSubmit={submit}
      >
        <label>
          X 帖子链接
          <input name="url" type="url" required placeholder="https://x.com/…" />
        </label>
        <label className="github-bookmark-title-input">
          收藏标题
          <input name="title" maxLength={160} required />
        </label>
        <label className="github-bookmark-text-input">
          帖子正文
          <textarea name="text" rows={5} />
        </label>
        <label className="github-bookmark-text-input">
          配图
          <input
            name="images"
            type="file"
            accept={imageTypes.join(",")}
            multiple
          />
        </label>
        <button type="submit" className="secondary-button" disabled={saving}>
          {saving ? "正在保存…" : "加入本机收藏"}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}

function BookmarkImages({ images }: { images: File[] }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const urls = images.map((image) => URL.createObjectURL(image));
    setUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);
  return (
    <ol className="x-bookmark-images">
      {urls.map((url, index) => (
        <li key={url}>
          <a
            href={url}
            download={images[index].name}
            aria-label={`保存第 ${index + 1} 张配图`}
          >
            <img src={url} alt={`配图 ${index + 1}`} loading="lazy" />
          </a>
        </li>
      ))}
    </ol>
  );
}

export function XBookmarkCard({
  bookmark,
  onRemove,
}: {
  bookmark: XBookmark;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const author = new URL(bookmark.url).pathname.split("/")[1];
  return (
    <article className="signal-card github-bookmark">
      <div className="signal-meta">
        <span className="source-by">
          <b>X</b>
          <span>·</span>
          <span className="author">@{author}</span>
        </span>
      </div>
      <details
        className="github-bookmark-reader"
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary className="card-title">
          {bookmark.title} <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="github-bookmark-reading">
          {bookmark.text && (
            <div className="github-bookmark-text">{bookmark.text}</div>
          )}
          {open && bookmark.images.length > 0 && (
            <BookmarkImages images={bookmark.images} />
          )}
          <a href={bookmark.url} target="_blank" rel="noreferrer">
            X 原帖 <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </details>
      <div className="signal-footer">
        <div className="card-actions">
          <button
            type="button"
            className="icon-button is-saved"
            onClick={onRemove}
            aria-label={`取消收藏 ${bookmark.title}`}
          >
            <Bookmark size={16} fill="currentColor" /> <span>已收藏</span>
          </button>
        </div>
      </div>
    </article>
  );
}
