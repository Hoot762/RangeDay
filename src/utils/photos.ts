export async function compressPhoto(file: File): Promise<{blob:Blob;width:number;height:number}> {
  let bitmap: ImageBitmap | null = null
  let image: HTMLImageElement | null = null
  let width=0; let height=0
  if ('createImageBitmap' in window) {
    try { bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}) } catch {}
  }
  if (!bitmap) {
    image=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Photo could not be decoded'));img.src=URL.createObjectURL(file)})
    width=image.naturalWidth;height=image.naturalHeight
  } else {width=bitmap.width;height=bitmap.height}
  const scale=Math.min(1,1280/Math.max(width,height));const canvas=document.createElement('canvas');canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas unavailable');ctx.drawImage(bitmap||image!,0,0,canvas.width,canvas.height)
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Photo encoding failed')),'image/jpeg',0.78))
  bitmap?.close();if(image?.src)URL.revokeObjectURL(image.src)
  return {blob,width:canvas.width,height:canvas.height}
}
