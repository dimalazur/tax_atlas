"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { describeSnapshot, parseSnapshot } from "@/lib/tax/snapshot";
import { useAccount } from "@/components/tax/useAccount";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export default function SavedPage() {
  const account = useAccount();
  const saved = useQuery(
    api.comparisons.list,
    account.keyHash ? { keyHash: account.keyHash } : "skip",
  );
  const rename = useMutation(api.comparisons.rename);
  const remove = useMutation(api.comparisons.remove);
  const removeAccount = useMutation(api.comparisons.removeAccount);

  const [editing, setEditing] = useState<Id<"savedComparisons"> | null>(null);
  const [draftName, setDraftName] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [attaching, setAttaching] = useState("");
  const [attachError, setAttachError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function attach() {
    setAttachError("");
    const ok = await account.attach(attaching);
    if (!ok) setAttachError("That is not an account key.");
    else setAttaching("");
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-8">
        <Link
          href="/"
          className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          ← Back to calculator
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Saved comparisons</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          A saved comparison is the calculator&apos;s own link, kept under a key this
          browser holds. There is no email, no password and no name attached to it — the
          server stores your inputs and a hash of that key, and nothing else.
        </p>
      </header>

      {!account.ready && <p className="text-sm text-muted-foreground">Loading…</p>}

      {account.ready && !account.keyHash && (
        <Card className="mb-8 py-4">
          <CardContent className="px-4 sm:px-6">
            <p className="text-sm text-muted-foreground">
              This browser holds no key yet. Save a comparison on the{" "}
              <Link href="/" className="underline underline-offset-4">
                calculator
              </Link>{" "}
              and one is created for you — or enter a key you already have below.
            </p>
          </CardContent>
        </Card>
      )}

      {account.keyHash && saved === undefined && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}

      {saved && saved.length === 0 && (
        <p className="mb-8 text-sm text-muted-foreground">
          Nothing saved under this key yet.
        </p>
      )}

      {saved && saved.length > 0 && (
        <div className="mb-8 flex flex-col gap-3">
          {saved.map((c) => (
            <Card key={c._id} className="py-4">
              <CardContent className="px-4 sm:px-6">
                {editing === c._id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      autoFocus
                      value={draftName}
                      maxLength={60}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="w-72"
                      aria-label="New name"
                    />
                    <Button
                      size="sm"
                      onClick={async () => {
                        await rename({ keyHash: account.keyHash, id: c._id, name: draftName });
                        setEditing(null);
                      }}
                    >
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <Link
                        href={`/${c.query}&saved=${c._id}`}
                        className="font-medium underline underline-offset-4"
                      >
                        {c.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {describeSnapshot(parseSnapshot(c.query))} · saved {day(c.updatedAt)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDraftName(c.name);
                          setEditing(c._id);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => remove({ keyHash: account.keyHash, id: c._id })}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Your key</h2>
        {account.key ? (
          <>
            <p className="mb-3 text-sm text-muted-foreground">
              Carry this key to another browser to reach the same saved comparisons. Anyone
              holding it can read and change them, and nobody — including this site — can
              recover it for you if it is lost.
            </p>
            {showKey ? (
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-md border bg-muted/50 px-3 py-2 text-sm tracking-wider">
                  {account.key}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigator.clipboard?.writeText(account.key)}
                >
                  Copy
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowKey(false)}>
                  Hide
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setShowKey(true)}>
                Show key
              </Button>
            )}
          </>
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">
            This browser holds no key.
          </p>
        )}
      </section>

      <section className="mb-8">
        <h2 className="mb-2 text-lg font-semibold">Use a key from another device</h2>
        <div className="flex flex-wrap items-end gap-2">
          <div className="grid gap-2">
            <Label htmlFor="attach-key">Account key</Label>
            <Input
              id="attach-key"
              value={attaching}
              onChange={(e) => setAttaching(e.target.value)}
              placeholder="ABCD2345-EFGH6789-JKMN2345-PQRS6789"
              className="w-96 max-w-full font-mono"
            />
          </div>
          <Button size="sm" onClick={attach} disabled={!attaching.trim()}>
            Use this key
          </Button>
        </div>
        {attachError && (
          <p className="mt-2 text-sm text-red-600 dark:text-red-400">{attachError}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          This replaces the key this browser holds. Anything saved under the old key stays
          on the server, reachable again by entering that key.
        </p>
      </section>

      {account.keyHash && (
        <section className="mb-8">
          <h2 className="mb-2 text-lg font-semibold">Leaving</h2>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={account.forget}>
              Forget this device
            </Button>
            {confirmDelete ? (
              <>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={async () => {
                    await removeAccount({ keyHash: account.keyHash });
                    account.forget();
                    setConfirmDelete(false);
                  }}
                >
                  Yes, delete everything
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setConfirmDelete(true)}>
                Delete the account and everything in it
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Forgetting removes the key from this browser only. Deleting removes every saved
            comparison and the account row itself from the server, permanently.
          </p>
        </section>
      )}
    </main>
  );
}
