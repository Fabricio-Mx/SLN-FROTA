"use client"

import { Download, Eye, Trash2 } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/hooks/use-toast"
import type { Colaborador, ColaboradorFormData, DriveFile, Vehicle } from "@/lib/types"

interface ColaboradorModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  colaborador?: Colaborador | null
  vehicles: Vehicle[]
  onSave: (data: ColaboradorFormData, veiculoId?: string | null, veiculoKm?: number | null) => void
}

const initialFormData: ColaboradorFormData = {
  nome: "",
  cpf: "",
  telefone: "",
  email: "",
  departamento: "",
  tipo: "",
  segmento: "",
  centroCusto: "",
  cep: "",
  endereco: "",
  dataVencimentoCNH: "",
  cnhNumero: "",
  cnhCategoria: "",
  cnhArquivos: [],
  documentos: [],
  imagensVeiculo: [],
  checklistVeiculo: [],
}

const MAX_VEHICLE_IMAGES = 8

const upperName = (file: DriveFile) => (file.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
const isTermoFile = (file: DriveFile) => upperName(file).includes("TERMO")
const isCnhFile = (file: DriveFile) => !isTermoFile(file) && upperName(file).includes("CNH")

/**
 * Antes existia um campo único "Outros Documentos", onde muita CNH foi enviada. A CNH que estiver lá
 * passa para o campo da CNH (vale ao salvar), e o campo do termo mostra só o termo.
 */
function splitLegacyDocuments(colaborador: Colaborador) {
  const documentos = colaborador.documentos || []
  const cnhArquivos = colaborador.cnhArquivos || []
  const known = new Set(cnhArquivos.map((file) => file.id))
  const cnhEmDocumentos = documentos.filter(isCnhFile)
  return {
    cnhArquivos: [...cnhArquivos, ...cnhEmDocumentos.filter((file) => !known.has(file.id))],
    documentos: documentos.filter((file) => !isCnhFile(file)),
  }
}

const CNH_CATEGORIAS = ["A", "B", "AB", "C", "AC", "D", "AD", "E", "AE"]

export function ColaboradorModal({
  open,
  onOpenChange,
  colaborador,
  vehicles,
  onSave,
}: ColaboradorModalProps) {
  const [formData, setFormData] = useState<ColaboradorFormData>(initialFormData)
  const [selectedVeiculoId, setSelectedVeiculoId] = useState<string | null>(null)
  const [selectedVeiculoKm, setSelectedVeiculoKm] = useState<string>("")
  const [errors, setErrors] = useState<Partial<Record<keyof ColaboradorFormData, string>>>({})
  const [uploadingDocs, setUploadingDocs] = useState(false)
  const [uploadingCnh, setUploadingCnh] = useState(false)
  const [uploadingVehicleImages, setUploadingVehicleImages] = useState(false)
  const [uploadingChecklist, setUploadingChecklist] = useState(false)

  const availableVehicles = vehicles.filter((vehicle) => {
    if (colaborador) {
      return !vehicle.colaboradorId || vehicle.colaboradorId === colaborador.id
    }

    return !vehicle.colaboradorId
  })

  useEffect(() => {
    if (colaborador) {
      setFormData({
        nome: colaborador.nome || "",
        cpf: colaborador.cpf || "",
        telefone: colaborador.telefone || "",
        email: colaborador.email || "",
        departamento: colaborador.departamento || "",
        tipo: colaborador.tipo || "",
        segmento: colaborador.segmento || "",
        centroCusto: colaborador.centroCusto || "",
        cep: "",
        endereco: "",
        dataVencimentoCNH: colaborador.dataVencimentoCNH || "",
        cnhNumero: colaborador.cnhNumero || "",
        cnhCategoria: colaborador.cnhCategoria || "",
        ...splitLegacyDocuments(colaborador),
        imagensVeiculo: colaborador.imagensVeiculo || [],
        checklistVeiculo: colaborador.checklistVeiculo || [],
      })

      const currentVehicle = vehicles.find((vehicle) => vehicle.colaboradorId === colaborador.id)
      setSelectedVeiculoId(currentVehicle?.id || null)
    } else {
      setFormData(initialFormData)
      setSelectedVeiculoId(null)
    }

    setSelectedVeiculoKm("")
    setErrors({})
  }, [colaborador, open, vehicles])

  const documentos = formData.documentos || []
  const termoDocs = documentos.filter(isTermoFile)
  const outrosDocs = documentos.filter((file) => !isTermoFile(file))
  const cnhArquivos = formData.cnhArquivos || []
  const imagensVeiculo = formData.imagensVeiculo || []
  const checklistVeiculo = formData.checklistVeiculo || []

  const formatCPF = (value: string) => {
    const numbers = value.replace(/\D/g, "").slice(0, 14)

    if (numbers.length > 11) {
      return numbers
        .replace(/(\d{2})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})(\d)/, "$1/$2")
        .replace(/(\d{4})(\d{1,2})$/, "$1-$2")
    }

    return numbers
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})/, "$1-$2")
      .replace(/(-\d{2})\d+?$/, "$1")
  }

  const formatTelefone = (value: string) => {
    const numbers = value.replace(/\D/g, "")
    if (numbers.length <= 10) {
      return numbers
        .replace(/(\d{2})(\d)/, "($1) $2")
        .replace(/(\d{4})(\d)/, "$1-$2")
        .replace(/(-\d{4})\d+?$/, "$1")
    }

    return numbers
      .replace(/(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{5})(\d)/, "$1-$2")
      .replace(/(-\d{4})\d+?$/, "$1")
  }

  const formatDateBr = (value: string) => {
    if (!value) return ""

    const [year, month, day] = value.split("-")
    if (year && month && day) return `${day}/${month}/${year}`

    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) return ""

    return parsed.toLocaleDateString("pt-BR")
  }

  const sanitizeFileName = (value: string) => {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
  }

  const isValidEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  }

  const selectedVehicle = selectedVeiculoId
    ? vehicles.find((vehicle) => vehicle.id === selectedVeiculoId) || null
    : null

  useEffect(() => {
    if (selectedVehicle) {
      setSelectedVeiculoKm(String(selectedVehicle.km ?? ""))
    } else {
      setSelectedVeiculoKm("")
    }
  }, [selectedVehicle])

  const canGenerateTermo = Boolean(
    selectedVehicle &&
      formData.nome.trim() &&
      formData.cpf.trim() &&
      formData.dataVencimentoCNH
  )

  const handleGenerateTermo = async () => {
    if (!selectedVehicle) {
      toast({
        title: "Aviso",
        description: "Selecione um veículo para gerar o termo.",
      })
      return
    }

    const payload = {
      name: formData.nome.trim(),
      inumber: formData.cpf.trim(),
      date: formatDateBr(formData.dataVencimentoCNH),
      md: selectedVehicle.modelo || "",
      plc: selectedVehicle.placa || "",
    }

    if (!payload.name || !payload.inumber || !payload.date || !payload.md || !payload.plc) {
      toast({
        title: "Aviso",
        description: "Preencha os dados do colaborador e selecione o veículo.",
      })
      return
    }

    try {
      const url = `/api/termo?name=${encodeURIComponent(payload.name)}&inumber=${encodeURIComponent(payload.inumber)}&date=${encodeURIComponent(payload.date)}&md=${encodeURIComponent(payload.md)}&plc=${encodeURIComponent(payload.plc)}`
      window.open(url, "_blank")
      toast({ title: "Sucesso", description: "Termo aberto em nova guia." })
    } catch {
      toast({
        title: "Erro",
        description: "Não foi possível abrir o termo.",
        variant: "destructive",
      })
    }
  }

  const uploadDriveFile = async (file: File, label: string, subfolder: string): Promise<DriveFile> => {
    const body = new FormData()
    body.append("file", file)
    body.append("entityType", "colaboradores")
    body.append("entityId", sanitizeFileName(formData.cpf || "sem-cpf"))
    body.append("label", label)
    body.append("subfolder", subfolder)

    const res = await fetch("/api/drive/upload", {
      method: "POST",
      body,
    })

    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      throw new Error(data?.error || "Falha ao enviar arquivo.")
    }

    return res.json()
  }

  const handleUploadDocumentos = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    if (!formData.cpf.trim()) {
      toast({
        title: "Aviso",
        description: "Informe o CPF antes de enviar documentos.",
      })
      return
    }

    setUploadingDocs(true)

    try {
      const uploaded = [...documentos]

      for (const file of Array.from(files)) {
        // "termo" no nome: é assim que o sistema reconhece o termo assinado (tabela de veículos, documentos).
        const data = await uploadDriveFile(file, "termo_responsabilidade_veiculo", "documentos")
        uploaded.push(data)
      }

      setFormData((current) => ({ ...current, documentos: uploaded }))
      toast({ title: "Sucesso", description: "Termo de responsabilidade enviado para o Drive." })
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Falha ao enviar o termo.",
        variant: "destructive",
      })
    } finally {
      setUploadingDocs(false)
    }
  }

  const handleUploadCnh = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    if (!formData.cpf.trim()) {
      toast({
        title: "Aviso",
        description: "Informe o CPF antes de enviar a CNH.",
      })
      return
    }

    setUploadingCnh(true)

    try {
      const uploaded = [...cnhArquivos]

      for (const file of Array.from(files)) {
        const data = await uploadDriveFile(file, "cnh", "cnh")
        uploaded.push(data)
      }

      setFormData((current) => ({ ...current, cnhArquivos: uploaded }))
      toast({ title: "Sucesso", description: "CNH enviada para o Drive." })
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Falha ao enviar a CNH.",
        variant: "destructive",
      })
    } finally {
      setUploadingCnh(false)
    }
  }

  const handleRemoveCnh = (fileId: string) => {
    setFormData((current) => ({
      ...current,
      cnhArquivos: (current.cnhArquivos || []).filter((file) => file.id !== fileId),
    }))
  }

  const handleUploadVehicleImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    if (!formData.cpf.trim()) {
      toast({
        title: "Aviso",
        description: "Informe o CPF antes de enviar imagens.",
      })
      return
    }

    const current = [...imagensVeiculo]
    const remaining = MAX_VEHICLE_IMAGES - current.length

    if (remaining <= 0) {
      toast({
        title: "Aviso",
        description: `Limite de ${MAX_VEHICLE_IMAGES} imagens do veículo atingido.`,
      })
      return
    }

    setUploadingVehicleImages(true)

    try {
      const uploaded = [...current]

      const selected = Array.from(files)
      if (selected.length > remaining) {
        toast({ title: "Aviso", description: `Só cabem mais ${remaining} imagem(ns); as demais foram ignoradas.` })
      }
      for (const file of selected.slice(0, remaining)) {
        const data = await uploadDriveFile(file, `registro_veiculo_${uploaded.length + 1}`, "veiculo")
        uploaded.push(data)
      }

      setFormData((currentFormData) => ({ ...currentFormData, imagensVeiculo: uploaded }))
      toast({ title: "Sucesso", description: "Imagens do veículo enviadas para o Drive." })
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Falha ao enviar imagens.",
        variant: "destructive",
      })
    } finally {
      setUploadingVehicleImages(false)
    }
  }

  const handleUploadChecklist = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    if (!formData.cpf.trim()) {
      toast({ title: "Aviso", description: "Informe o CPF antes de enviar o checklist." })
      return
    }

    setUploadingChecklist(true)
    try {
      const uploaded = [...checklistVeiculo]
      for (const file of Array.from(files)) {
        uploaded.push(await uploadDriveFile(file, "checklist_veiculo", "checklist"))
      }
      setFormData((current) => ({ ...current, checklistVeiculo: uploaded }))
      toast({ title: "Sucesso", description: "Checklist do veículo enviado para o Drive." })
    } catch (error) {
      toast({
        title: "Erro",
        description: error instanceof Error ? error.message : "Falha ao enviar o checklist.",
        variant: "destructive",
      })
    } finally {
      setUploadingChecklist(false)
    }
  }

  const removeAttachment = (field: "documentos" | "imagensVeiculo" | "checklistVeiculo", fileId: string) => {
    setFormData((current) => ({ ...current, [field]: (current[field] || []).filter((file) => file.id !== fileId) }))
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof ColaboradorFormData, string>> = {}

    if (!formData.nome.trim()) {
      newErrors.nome = "Nome é obrigatório"
    }

    const cpfNumbers = formData.cpf.replace(/\D/g, "")
    if (!cpfNumbers) {
      newErrors.cpf = "CPF/CNPJ é obrigatório"
    } else if (cpfNumbers.length !== 11 && cpfNumbers.length !== 14) {
      newErrors.cpf = "Informe um CPF (11 dígitos) ou CNPJ (14 dígitos)"
    }

    const telefoneNumbers = formData.telefone.replace(/\D/g, "")
    if (telefoneNumbers && (telefoneNumbers.length < 10 || telefoneNumbers.length > 11)) {
      newErrors.telefone = "Telefone inválido"
    }

    if (formData.email.trim() && !isValidEmail(formData.email.trim())) {
      newErrors.email = "E-mail inválido"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()

    if (validateForm()) {
      const kmValue = selectedVeiculoKm.trim() === "" ? null : Number(selectedVeiculoKm)
      onSave(
        {
          ...formData,
          cep: "",
          endereco: "",
        },
        selectedVeiculoId,
        Number.isNaN(kmValue) ? null : kmValue,
      )
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            {colaborador ? "Editar Colaborador" : "Adicionar Colaborador"}
          </DialogTitle>
          <DialogDescription>
            {colaborador
              ? "Atualize as informações do colaborador."
              : "Preencha os dados do novo colaborador."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="nome">Nome Completo</Label>
              <Input
                id="nome"
                placeholder="João da Silva"
                value={formData.nome}
                onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
              />
              {errors.nome ? <p className="text-sm text-destructive">{errors.nome}</p> : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="cpf">CPF / CNPJ</Label>
              <Input
                id="cpf"
                placeholder="000.000.000-00"
                value={formData.cpf}
                onChange={(e) => setFormData({ ...formData, cpf: formatCPF(e.target.value) })}
                maxLength={18}
              />
              {errors.cpf ? <p className="text-sm text-destructive">{errors.cpf}</p> : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="telefone">Telefone</Label>
              <Input
                id="telefone"
                type="tel"
                placeholder="(00) 00000-0000"
                value={formData.telefone}
                onChange={(e) => setFormData({ ...formData, telefone: formatTelefone(e.target.value) })}
                maxLength={15}
              />
              {errors.telefone ? <p className="text-sm text-destructive">{errors.telefone}</p> : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                placeholder="colaborador@empresa.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              />
              {errors.email ? <p className="text-sm text-destructive">{errors.email}</p> : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="departamento">Departamento</Label>
              <Input
                id="departamento"
                placeholder="Comercial, Operações, etc."
                value={formData.departamento}
                onChange={(e) => setFormData({ ...formData, departamento: e.target.value })}
              />
              {errors.departamento ? <p className="text-sm text-destructive">{errors.departamento}</p> : null}
            </div>

            <div className="grid gap-2">
              <Label htmlFor="tipo">Tipo</Label>
              <Input
                id="tipo"
                placeholder="Ex: 1 - SLN, 5 - PJ, 6 - Autonomo"
                value={formData.tipo}
                onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="segmento">Segmento</Label>
              <Input
                id="segmento"
                placeholder="Ex: TELECOM, OBRA"
                value={formData.segmento}
                onChange={(e) => setFormData({ ...formData, segmento: e.target.value.toUpperCase() })}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="centroCusto">Centro de Custo</Label>
              <Input
                id="centroCusto"
                placeholder="Ex: 101 - Operação"
                value={formData.centroCusto}
                onChange={(e) => setFormData({ ...formData, centroCusto: e.target.value })}
              />
            </div>

            <div className="grid gap-3 rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-foreground">CNH</p>

              <div className="grid gap-2">
                <Label htmlFor="cnhNumero">Número de Registro</Label>
                <Input
                  id="cnhNumero"
                  inputMode="numeric"
                  placeholder="00000000000"
                  value={formData.cnhNumero}
                  onChange={(e) => setFormData({ ...formData, cnhNumero: e.target.value.replace(/\D/g, "").slice(0, 11) })}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="cnhCategoria">Categoria</Label>
                <Select
                  value={formData.cnhCategoria || "none"}
                  onValueChange={(value) => setFormData({ ...formData, cnhCategoria: value === "none" ? "" : value })}
                >
                  <SelectTrigger id="cnhCategoria">
                    <SelectValue placeholder="Selecione a categoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Não informada</SelectItem>
                    {CNH_CATEGORIAS.map((categoria) => (
                      <SelectItem key={categoria} value={categoria}>
                        {categoria}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="dataVencimentoCNH">Data de Vencimento</Label>
                <Input
                  id="dataVencimentoCNH"
                  type="date"
                  value={formData.dataVencimentoCNH}
                  onChange={(e) => setFormData({ ...formData, dataVencimentoCNH: e.target.value })}
                />
                {errors.dataVencimentoCNH ? (
                  <p className="text-sm text-destructive">{errors.dataVencimentoCNH}</p>
                ) : null}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="cnhArquivos">Arquivo da CNH (PDF ou imagem)</Label>
                <Input
                  id="cnhArquivos"
                  type="file"
                  multiple
                  accept=".pdf,image/*"
                  onChange={(e) => handleUploadCnh(e.target.files)}
                  disabled={uploadingCnh}
                />
                {cnhArquivos.length > 0 ? (
                  <div className="grid gap-2">
                    {cnhArquivos.map((arquivo) => (
                      <div
                        key={arquivo.id}
                        className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1.5"
                      >
                        <span className="truncate text-xs text-muted-foreground">{arquivo.name}</span>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" asChild>
                            <a
                              href={`/api/drive/file/${arquivo.id}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Visualizar CNH"
                            >
                              <Eye className="h-4 w-4" />
                            </a>
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" asChild>
                            <a href={`/api/drive/file/${arquivo.id}?download=1`} title="Baixar CNH">
                              <Download className="h-4 w-4" />
                            </a>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => handleRemoveCnh(arquivo.id)}
                            title="Remover da ficha"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {uploadingCnh
                    ? "Enviando CNH..."
                    : "A CNH é salva no Drive da empresa e pode ser visualizada ou baixada aqui."}
                </p>
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="documentos">Termo de Responsabilidade Veículo</Label>
              <Input
                id="documentos"
                type="file"
                multiple
                accept=".pdf,image/*"
                onChange={(e) => {
                  void handleUploadDocumentos(e.target.files)
                  e.target.value = ""
                }}
                disabled={uploadingDocs}
              />
              <AttachmentList files={termoDocs} onRemove={(id) => removeAttachment("documentos", id)} />
              {outrosDocs.length > 0 ? (
                <div className="space-y-1.5 rounded-md border border-dashed border-border p-2">
                  <p className="text-[0.7rem] font-medium text-muted-foreground">Outros arquivos enviados antes (não são o termo)</p>
                  <AttachmentList files={outrosDocs} onRemove={(id) => removeAttachment("documentos", id)} />
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {uploadingDocs ? "Enviando termo..." : "Anexe o termo assinado (PDF ou foto). O arquivo vai para o Drive da empresa."}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="veiculo">Veículo (Placa)</Label>
              <Select
                value={selectedVeiculoId || "none"}
                onValueChange={(value) => setSelectedVeiculoId(value === "none" ? null : value)}
              >
                <SelectTrigger id="veiculo">
                  <SelectValue placeholder="Selecione um veículo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum veículo</SelectItem>
                  {availableVehicles.map((vehicle) => (
                    <SelectItem key={vehicle.id} value={vehicle.id}>
                      {vehicle.placa} - {vehicle.modelo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {availableVehicles.length === 0
                  ? "Nenhum veículo disponível"
                  : `${availableVehicles.length} veículo(s) disponível(is)`}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="veiculoKm">KM do Veículo</Label>
              <Input
                id="veiculoKm"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={selectedVeiculoKm}
                onChange={(e) => setSelectedVeiculoKm(e.target.value)}
                disabled={!selectedVeiculoId}
                placeholder="Ex: 28950"
              />
              <p className="text-xs text-muted-foreground">
                {selectedVeiculoId ? "Atualize o KM do veículo selecionado." : "Selecione um veículo para editar o KM."}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="checklistVeiculo">Checklist do Veículo</Label>
              <Input
                id="checklistVeiculo"
                type="file"
                multiple
                accept=".pdf,image/*"
                onChange={(e) => {
                  void handleUploadChecklist(e.target.files)
                  e.target.value = ""
                }}
                disabled={uploadingChecklist}
              />
              <AttachmentList files={checklistVeiculo} onRemove={(id) => removeAttachment("checklistVeiculo", id)} />
              <p className="text-xs text-muted-foreground">
                {uploadingChecklist ? "Enviando checklist..." : "Anexe o checklist (vistoria) do veículo em PDF ou foto."}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="imagensVeiculo">Imagens do Veículo (opcional)</Label>
              <Input
                id="imagensVeiculo"
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  void handleUploadVehicleImages(e.target.files)
                  e.target.value = ""
                }}
                disabled={uploadingVehicleImages || imagensVeiculo.length >= MAX_VEHICLE_IMAGES}
              />
              <AttachmentList files={imagensVeiculo} onRemove={(id) => removeAttachment("imagensVeiculo", id)} />
              <p className="text-xs text-muted-foreground">
                {uploadingVehicleImages
                  ? "Enviando imagens..."
                  : `Você pode enviar até ${MAX_VEHICLE_IMAGES} imagens do veículo para registro. ${imagensVeiculo.length}/${MAX_VEHICLE_IMAGES} anexada(s).`}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" variant="outline" onClick={handleGenerateTermo} disabled={!canGenerateTermo}>
              Gerar Termo
            </Button>
            <Button type="submit">
              {colaborador ? "Salvar Alterações" : "Adicionar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Arquivos anexados na ficha: abrir, baixar e remover (a remoção vale ao salvar). */
function AttachmentList({ files, onRemove }: { files: DriveFile[]; onRemove: (fileId: string) => void }) {
  if (files.length === 0) return null
  return (
    <div className="space-y-1.5">
      {files.map((file) => (
        <div key={file.id} className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
          <span className="min-w-0 truncate text-muted-foreground" title={file.name}>
            {file.name}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" asChild title="Visualizar">
              <a href={`/api/drive/file/${file.id}`} target="_blank" rel="noreferrer">
                <Eye className="h-4 w-4" />
              </a>
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" asChild title="Baixar">
              <a href={`/api/drive/file/${file.id}?download=1`}>
                <Download className="h-4 w-4" />
              </a>
            </Button>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => onRemove(file.id)} title="Remover da ficha">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  )
}
