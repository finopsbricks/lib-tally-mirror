'use client';
// @ts-check

import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@alexjv89/lib-ui/lib/utils';
import { Button } from '@alexjv89/lib-ui/primitives/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@alexjv89/lib-ui/primitives/command';
import { Popover, PopoverContent, PopoverTrigger } from '@alexjv89/lib-ui/primitives/popover';

/**
 * A group picked by typing part of its name, for a GET filter form: the chosen group's GUID
 * goes in a hidden input named `name`. A company has a couple of hundred groups (Citara: 212),
 * too many to scroll a select for. Built from lib-ui's Popover and Command, as its Combobox
 * is, with a label and a popover wide enough for long group names.
 * @param {{groups: {guid: string, name: string}[], value: string, name?: string, label?: string, className?: string}} props
 *   `value` is the chosen group's GUID, '' for all groups
 */
export default function GroupPicker({ groups, value, name = 'group', label = 'Parent group', className }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(value);
  const current = groups.find((g) => g.guid === chosen);
  const sorted = [...groups].sort((a, b) => a.name.localeCompare(b.name));

  const pick = (/** @type {string} */ guid) => {
    setChosen(guid);
    setOpen(false);
  };

  return (
    <>
      <input type="hidden" name={name} value={chosen} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={`${label}: ${current ? current.name : 'all groups'}`}
            className={cn('justify-between font-normal', !current && 'text-muted-foreground', className)}
          >
            <span className="truncate">{current ? current.name : 'All groups'}</span>
            <ChevronDown aria-hidden="true" className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
          <Command>
            <CommandInput placeholder="Search groups…" aria-label="Search groups" />
            <CommandList>
              <CommandEmpty>No group has that name.</CommandEmpty>
              <CommandGroup>
                <CommandItem value="All groups" onSelect={() => pick('')}>
                  <Check aria-hidden="true" className={cn(chosen ? 'opacity-0' : 'opacity-100')} />
                  All groups
                </CommandItem>
                {sorted.map((g) => (
                  <CommandItem key={g.guid} value={g.name} onSelect={() => pick(g.guid)}>
                    <Check aria-hidden="true" className={cn(chosen === g.guid ? 'opacity-100' : 'opacity-0')} />
                    <span className="break-words">{g.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
