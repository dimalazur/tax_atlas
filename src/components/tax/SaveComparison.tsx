"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { describeSnapshot, parseSnapshot } from "@/lib/tax/snapshot";
import { useAccount } from "./useAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** shape of a Convex document id, before one is handed to the server */
const ID_PATTERN = /^[a-z0-9]{20,40}$/;

/** saving the current inputs under a name, and updating the one that was opened */
export function SaveComparison({ search }: { search: string }) {
  const account = useAccount();
  const saveComparison = useMutation(api.comparisons.save);
  const saved = useQuery(
    api.comparisons.list,
    account.keyHash ? { keyHash: account.keyHash } : "skip",
  );

  const [openId, setOpenId] = useState<Id<"savedComparisons"> | null>(null);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("saved") ?? "";
    if (ID_PATTERN.test(id)) setOpenId(id as Id<"savedComparisons">);
  }, []);

  const open = saved?.find((s) => s._id === openId);
  const changed = open ? open.query !== search : false;

  async function store(chosenName: string, id?: Id<"savedComparisons">) {
    setError("");
    try {
      const keyHash = await account.ensure();
      const newId = await saveComparison({ keyHash, name: chosenName, query: search, id });
      setOpenId(newId);
      setNaming(false);
      setName("");
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      setError(message.split("Uncaught Error:").pop()?.split("\n")[0].trim() || "Save failed");
    }
  }

  if (naming) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && store(name)}
          placeholder={describeSnapshot(parseSnapshot(search))}
          maxLength={60}
          className="w-72"
          aria-label="Name for this comparison"
        />
        <Button size="sm" onClick={() => store(name)}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setNaming(false)}>
          Cancel
        </Button>
        {error && <span className="text-sm text-red-600 dark:text-red-400">{error}</span>}
      </div>
    );
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
      {open ? (
        <>
          <span className="text-muted-foreground">
            Opened <span className="font-medium text-foreground">{open.name}</span>
            {!changed && " · up to date"}
          </span>
          {changed && (
            <>
              <Button size="sm" onClick={() => store(open.name, open._id)}>
                Update it
              </Button>
              <Button size="sm" variant="outline" onClick={() => setNaming(true)}>
                Save as new
              </Button>
            </>
          )}
        </>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setNaming(true)}>
          Save this comparison
        </Button>
      )}

      {error && <span className="text-red-600 dark:text-red-400">{error}</span>}
    </div>
  );
}
