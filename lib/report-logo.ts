/** Logo da SLN reduzido para não pesar as planilhas exportadas (roda no navegador). */
export async function reportLogoBase64(): Promise<{ base64: string; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.src = "/images/sln-logo.png"
    await img.decode()
    const w = 360
    const h = Math.round((img.naturalHeight / img.naturalWidth) * w)
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    canvas.getContext("2d")!.drawImage(img, 0, 0, w, h)
    return { base64: canvas.toDataURL("image/png"), w, h }
  } catch {
    return null
  }
}
