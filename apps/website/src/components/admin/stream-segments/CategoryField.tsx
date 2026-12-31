import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Label,
} from "@headlessui/react";
import { keepPreviousData } from "@tanstack/react-query";
import debounce from "lodash/debounce";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";

import { trpc } from "@/utils/trpc";

export type Category = { id: string; name: string };

type CategoryFieldProps = {
  value: Category | null;
  onChange: (category: Category | null) => void;
};

const optionClasses = "flex items-center gap-2 px-2 py-1 text-black";

export function CategoryField({ value, onChange }: CategoryFieldProps) {
  const [query, setQuery] = useState("");
  const updateQuery = useMemo(() => debounce(setQuery, 300), []);
  useEffect(() => () => updateQuery.cancel(), [updateQuery]);

  const categories = trpc.adminStreamSegments.searchCategories.useQuery(query, {
    enabled: !!query,
    placeholderData: keepPreviousData,
  });

  return (
    <Combobox
      value={value}
      onChange={onChange}
      by="id"
      onClose={() => {
        updateQuery.cancel();
        setQuery("");
      }}
    >
      <div className="relative flex-1">
        <Label>Twitch category</Label>
        <ComboboxInput
          autoComplete="off"
          displayValue={(category: Category | null) => category?.name ?? ""}
          onChange={(event) => updateQuery(event.target.value.trim())}
          placeholder="Search for a category..."
          required
          className="w-full rounded-xs border border-gray-700 bg-white p-1 px-2 text-black"
        />

        {query && (
          <ComboboxOptions
            as="ul"
            className="absolute top-full left-0 z-30 mt-1 max-h-80 w-full overflow-auto rounded-xs border border-gray-700 bg-white shadow-lg"
          >
            {categories.isError ? (
              <li className={optionClasses}>Could not search categories</li>
            ) : !categories.data ? (
              <li className={optionClasses}>Searching...</li>
            ) : !categories.data.length ? (
              <li className={optionClasses}>No categories found</li>
            ) : (
              categories.data.map(({ id, name, box_art_url: image }) => (
                <ComboboxOption
                  key={id}
                  value={{ id, name }}
                  as="li"
                  className={`${optionClasses} cursor-pointer data-focus:bg-gray-200`}
                >
                  <Image
                    src={image}
                    alt=""
                    width={30}
                    height={40}
                    unoptimized
                    className="h-10 w-7.5 object-cover"
                  />
                  {name}
                </ComboboxOption>
              ))
            )}
          </ComboboxOptions>
        )}
      </div>
    </Combobox>
  );
}
