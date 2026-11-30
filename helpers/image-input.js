ObjC.import("Foundation");
ObjC.import("ImageIO");

function run(argv) {
  const types = {
    "public.png": "png", "public.jpeg": "jpeg", "public.heic": "heic", "public.heif": "heif",
    "public.avif": "avif", "public.tiff": "tiff", "com.compuserve.gif": "gif",
    "org.webmproject.webp": "webp", "com.microsoft.bmp": "bmp"
  };
  const manager = $.NSFileManager.defaultManager;
  const input = $.NSURL.fileURLWithPath(argv[0]);
  const source = $.CGImageSourceCreateWithURL(input, null);
  if (!source) return "";
  const kind = types[ObjC.unwrap(ObjC.castRefToObject($.CGImageSourceGetType(source)))];
  if (!kind) return "";
  const index = kind === "heic" || kind === "heif" ? $.CGImageSourceGetPrimaryImageIndex(source) : 0;
  const properties = ObjC.castRefToObject($.CGImageSourceCopyPropertiesAtIndex(source, index, null));
  const width = Number(ObjC.unwrap(properties.objectForKey(ObjC.castRefToObject($.kCGImagePropertyPixelWidth))));
  const height = Number(ObjC.unwrap(properties.objectForKey(ObjC.castRefToObject($.kCGImagePropertyPixelHeight))));
  const limit = 12 * 1024 * 1024;
  const size = Number(ObjC.unwrap(manager.attributesOfItemAtPathError(argv[0], null).objectForKey($.NSFileSize)));
  const fits = size > 0 && size <= limit && Math.max(width, height) > 0 && Math.max(width, height) <= 4096;
  const alternate = argv[2] === "alternate";
  if (!alternate && fits && (kind === "png" || kind === "jpeg")) return kind + " original";

  const alpha = ObjC.unwrap(properties.objectForKey(ObjC.castRefToObject($.kCGImagePropertyHasAlpha)));
  const png = alternate ? kind === "jpeg" : Boolean(alpha) || ["png", "bmp", "tiff", "gif"].includes(kind);
  const format = png ? "png" : "jpeg";
  const output = $.NSURL.fileURLWithPath(argv[1]);
  const quality = $({"LossyCompressionQuality": 0.88});
  for (const maxSize of [3072, 1536]) {
    const options = $({
      CreateThumbnailFromImageAlways: true,
      CreateThumbnailWithTransform: true,
      ThumbnailMaxPixelSize: maxSize
    });
    const image = $.CGImageSourceCreateThumbnailAtIndex(source, index, options);
    if (!image) break;
    const destination = $.CGImageDestinationCreateWithURL(output, $("public." + format), 1, null);
    if (!destination) break;
    $.CGImageDestinationAddImage(destination, image, quality);
    if (!$.CGImageDestinationFinalize(destination)) continue;
    const size = Number(ObjC.unwrap(manager.attributesOfItemAtPathError(argv[1], null).objectForKey($.NSFileSize)));
    if (size > 0 && size <= limit) return kind + " " + format + (fits ? " direct" : "");
  }
  return kind;
}
