"use client"

import { useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatQtd, type AlmoxMaterial } from "@/lib/almox-shared"
import { cn } from "@/lib/utils"

type Props = {
  materiais: AlmoxMaterial[]
  value: string
  onChange: (material: AlmoxMaterial) => void
  invalid?: boolean
}

/** Busca de material por código ou descrição, mostrando o saldo atual. */
export function MaterialPicker({ materiais, value, onChange, invalid }: Props) {
  const [open, setOpen] = useState(false)
  const selected = materiais.find((m) => m.id === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          className="h-9 w-full min-w-0 justify-between px-2.5 font-normal"
        >
          {selected ? (
            <span className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-mono text-xs text-muted-foreground">{selected.codigo}</span>
              <span className="truncate">{selected.descricao}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">Buscar material…</span>
          )}
          <ChevronsUpDown className="ml-1 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(560px,92vw)] p-0" align="start">
        <Command
          filter={(itemValue, search) => (itemValue.toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}
        >
          <CommandInput placeholder="Código ou descrição…" />
          <CommandList className="max-h-72">
            <CommandEmpty>Nenhum material encontrado. Cadastre em Materiais.</CommandEmpty>
            <CommandGroup>
              {materiais
                .filter((m) => m.ativo || m.id === value)
                .map((m) => (
                  <CommandItem
                    key={m.id}
                    value={`${m.codigo} ${m.descricao}`}
                    onSelect={() => {
                      onChange(m)
                      setOpen(false)
                    }}
                    className="gap-2"
                  >
                    <Check className={cn("h-4 w-4 shrink-0", m.id === value ? "opacity-100" : "opacity-0")} />
                    <span className="w-24 shrink-0 font-mono text-xs text-muted-foreground">{m.codigo}</span>
                    <span className="min-w-0 flex-1 truncate">{m.descricao}</span>
                    <span
                      className={cn(
                        "shrink-0 text-xs tabular-nums",
                        m.saldo <= 0 ? "text-red-600" : m.saldo <= m.estoqueMinimo ? "text-amber-600" : "text-muted-foreground",
                      )}
                    >
                      saldo {formatQtd(m.saldo)} {m.unidade}
                    </span>
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
