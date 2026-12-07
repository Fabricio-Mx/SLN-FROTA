import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import {
  describeDriveError,
  ensureFolder,
  findFile,
  getDriveClients,
  getDriveRootFolderId,
  readDriveFileContent,
  readJsonFile,
  upsertBinaryFile,
  upsertJsonFile,
} from "@/lib/google-drive"
import { normalizeSinistrosStore, type SinistroAnexo, type SinistrosStore } from "@/lib/sinistros-shared"

// Mesmo esquema das multas: JSON no Drive (pasta "sinistros") com espelho local em data/sinistros.
const SINISTROS_DATA_DIR = path.join(process.cwd(), "data", "sinistros")
const SINISTROS_FILE = "sinistros.json"
const SINISTROS_DRIVE_FOLDER = "sinistros"
const ANEXOS_FOLDER = "anexos"

function isReadonlyFilesystemError(error: unknown): boolean {
  if (!(error instanceof Error) || !("code" in error)) return false
  const code = (error as NodeJS.ErrnoException).code
  return code === "EROFS" || code === "EPERM" || code === "EACCES" || code === "ENOENT"
}

async function readLocalStore(): Promise<SinistrosStore> {
  try {
    const text = await readFile(path.join(SINISTROS_DATA_DIR, SINISTROS_FILE), "utf-8")
    return normalizeSinistrosStore(JSON.parse(text))
  } catch {
    return normalizeSinistrosStore(null)
  }
}

async function saveLocalStore(store: SinistrosStore): Promise<boolean> {
  try {
    await mkdir(SINISTROS_DATA_DIR, { recursive: true })
    await writeFile(path.join(SINISTROS_DATA_DIR, SINISTROS_FILE), JSON.stringify(store, null, 2), "utf-8")
    return true
  } catch (error) {
    if (isReadonlyFilesystemError(error)) return false
    throw error
  }
}

export async function loadSinistrosStore(): Promise<{ store: SinistrosStore; loadedFromDrive: boolean }> {
  let store = await readLocalStore()
  let loadedFromDrive = false

  try {
    const rootId = getDriveRootFolderId()
    for (const drive of await getDriveClients()) {
      try {
        const folderId = await ensureFolder(drive, SINISTROS_DRIVE_FOLDER, rootId)
        const file = await findFile(drive, SINISTROS_FILE, folderId)
        if (file?.id) {
          store = normalizeSinistrosStore(await readJsonFile<SinistrosStore>(drive, file.id))
          await saveLocalStore(store)
          loadedFromDrive = true
        }
        break
      } catch {
        // Tenta o próximo cliente de autenticação.
      }
    }
  } catch {
    // Mantém o espelho local como fallback.
  }

  return { store, loadedFromDrive }
}

export async function persistSinistrosStore(store: SinistrosStore) {
  let drivePersisted = false
  let driveError: string | null = null

  try {
    const rootId = getDriveRootFolderId()
    for (const drive of await getDriveClients()) {
      try {
        const folderId = await ensureFolder(drive, SINISTROS_DRIVE_FOLDER, rootId)
        await upsertJsonFile(drive, folderId, SINISTROS_FILE, store)
        drivePersisted = true
        driveError = null
        break
      } catch (error) {
        driveError = describeDriveError(error)
      }
    }
  } catch (error) {
    driveError = describeDriveError(error)
  }

  const localPersisted = await saveLocalStore(store)
  return { drivePersisted, driveError, localPersisted }
}

function localAnexoPath(fileName: string) {
  return path.join(SINISTROS_DATA_DIR, ANEXOS_FOLDER, path.basename(fileName))
}

/** Guarda um anexo (foto, BO, CNH) no Drive (sinistros/anexos) e no espelho local. */
export async function saveSinistroAnexo(fileName: string, buffer: Buffer, mimeType: string) {
  let driveId: string | null = null
  let driveError: string | null = null

  try {
    const rootId = getDriveRootFolderId()
    for (const drive of await getDriveClients()) {
      try {
        const sinistrosFolderId = await ensureFolder(drive, SINISTROS_DRIVE_FOLDER, rootId)
        const folderId = await ensureFolder(drive, ANEXOS_FOLDER, sinistrosFolderId)
        const response = await upsertBinaryFile(drive, folderId, fileName, buffer, mimeType)
        driveId = response.data.id ?? null
        driveError = null
        break
      } catch (error) {
        driveError = describeDriveError(error)
      }
    }
  } catch (error) {
    driveError = describeDriveError(error)
  }

  let localSaved = false
  try {
    await mkdir(path.dirname(localAnexoPath(fileName)), { recursive: true })
    await writeFile(localAnexoPath(fileName), buffer)
    localSaved = true
  } catch (error) {
    if (!isReadonlyFilesystemError(error)) throw error
  }

  return { driveId, driveError, localSaved }
}

export async function readSinistroAnexo(anexo: Pick<SinistroAnexo, "arquivo" | "driveId">): Promise<Buffer | null> {
  if (anexo.driveId) {
    try {
      for (const drive of await getDriveClients()) {
        try {
          return await readDriveFileContent(drive, anexo.driveId)
        } catch {
          // Tenta o próximo cliente de autenticação.
        }
      }
    } catch {
      // Drive indisponível: usa o espelho local.
    }
  }

  try {
    return await readFile(localAnexoPath(anexo.arquivo))
  } catch {
    return null
  }
}
