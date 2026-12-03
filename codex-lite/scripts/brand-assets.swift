// Rebuild the committed, text-free artwork with macOS CoreGraphics:
// swift -module-cache-path /private/tmp/codex-lite-swift-cache scripts/brand-assets.swift
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let sand = "#f1e6d2", coral = "#e5533d", mint = "#b7d6cb", teal = "#4b9790", sea = "#1d5a62"
enum Command { case move(CGFloat,CGFloat), line(CGFloat,CGFloat), curve(CGFloat,CGFloat,CGFloat,CGFloat,CGFloat,CGFloat), close }
struct Shape { let color:String; let commands:[Command] }
func wave(_ color:String,_ commands:[Command]) -> Shape { Shape(color:color,commands:commands) }
func circle(_ color:String,_ x:CGFloat,_ y:CGFloat,_ r:CGFloat) -> Shape {
  let k=r*0.5522847498
  return wave(color,[.move(x+r,y),.curve(x+r,y+k,x+k,y+r,x,y+r),.curve(x-k,y+r,x-r,y+k,x-r,y),.curve(x-r,y-k,x-k,y-r,x,y-r),.curve(x+k,y-r,x+r,y-k,x+r,y),.close])
}
func cgColor(_ hex:String) -> CGColor {
  let value=UInt32(hex.dropFirst(),radix:16)!
  return CGColor(colorSpace:CGColorSpace(name:CGColorSpace.sRGB)!,components:[CGFloat((value>>16)&255)/255,CGFloat((value>>8)&255)/255,CGFloat(value&255)/255,1])!
}
func render(_ name:String,_ width:Int,_ height:Int,_ shapes:[Shape],_ rounded:Bool=false,_ svg:Bool=true) throws {
  let context=CGContext(data:nil,width:width,height:height,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
  context.translateBy(x:0,y:CGFloat(height));context.scaleBy(x:1,y:-1)
  if rounded { context.addPath(CGPath(roundedRect:CGRect(x:0,y:0,width:width,height:height),cornerWidth:CGFloat(width)*0.25,cornerHeight:CGFloat(height)*0.25,transform:nil));context.clip() }
  context.setFillColor(cgColor(sand));context.fill(CGRect(x:0,y:0,width:width,height:height))
  let scale:CGFloat=name.hasPrefix("og") ? 1 : CGFloat(width)/64
  context.scaleBy(x:scale,y:scale)
  var paths=""
  for shape in shapes {
    let path=CGMutablePath();var d=""
    for command in shape.commands {
      switch command {
      case let .move(x,y): path.move(to:CGPoint(x:x,y:y));d+="M\(x) \(y)"
      case let .line(x,y): path.addLine(to:CGPoint(x:x,y:y));d+="L\(x) \(y)"
      case let .curve(a,b,c,e,x,y): path.addCurve(to:CGPoint(x:x,y:y),control1:CGPoint(x:a,y:b),control2:CGPoint(x:c,y:e));d+="C\(a) \(b) \(c) \(e) \(x) \(y)"
      case .close: path.closeSubpath();d+="Z"
      }
    }
    context.addPath(path);context.setFillColor(cgColor(shape.color));context.fillPath()
    paths+="<path fill=\"\(shape.color)\" d=\"\(d)\"/>"
  }
  let destination=CGImageDestinationCreateWithURL(root.appendingPathComponent(name+".png") as CFURL,UTType.png.identifier as CFString,1,nil)!
  CGImageDestinationAddImage(destination,context.makeImage()!,nil)
  guard CGImageDestinationFinalize(destination) else { fatalError("PNG export failed") }
  if svg {
    let w=name.hasPrefix("og") ? width : 64, h=name.hasPrefix("og") ? height : 64
    let content="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \(w) \(h)\" width=\"\(w)\" height=\"\(h)\"><defs><clipPath id=\"frame\"><rect width=\"\(w)\" height=\"\(h)\" rx=\"\(rounded ? 16 : 0)\"/></clipPath></defs><g clip-path=\"url(#frame)\"><path fill=\"\(sand)\" d=\"M0 0H\(w)V\(h)H0Z\"/>\(paths)</g></svg>\n"
    try content.write(to:root.appendingPathComponent(name+".svg"),atomically:true,encoding:.utf8)
  }
}
let icon=[
  circle(coral,38,24,13),
  wave(mint,[.move(0,37),.curve(14,29,22,30,34,36),.curve(46,42,55,38,64,33),.line(64,64),.line(0,64),.close]),
  wave(teal,[.move(0,44),.curve(14,34,24,35,36,42),.curve(48,49,55,45,64,40),.line(64,64),.line(0,64),.close]),
  wave(sea,[.move(0,53),.curve(14,43,24,44,36,51),.curve(48,58,55,54,64,49),.line(64,64),.line(0,64),.close])
]
try render("favicon",64,64,icon,true)
try render("favicon-32",32,32,icon,true,false)
try render("apple-touch-icon",180,180,icon,false,false)
let ocean=[
  circle(coral,694,235,87),
  wave(mint,[.move(0,372),.curve(166,265,311,279,469,360),.curve(650,453,828,391,972,335),.curve(1056,302,1136,310,1200,335),.line(1200,630),.line(0,630),.close]),
  wave(teal,[.move(0,439),.curve(168,330,312,342,472,423),.curve(651,514,830,453,975,397),.curve(1056,365,1136,372,1200,398),.line(1200,630),.line(0,630),.close]),
  wave(sea,[.move(0,507),.curve(170,397,314,410,475,491),.curve(653,581,832,520,977,464),.curve(1057,432,1137,439,1200,466),.line(1200,630),.line(0,630),.close])
]
try render("og-image",1200,630,ocean)
// PNG-backed ICO for browsers that request /favicon.ico without inspecting the head.
let png=try Data(contentsOf:root.appendingPathComponent("favicon-32.png"))
var ico=Data([0,0,1,0,1,0,32,32,0,0,1,0,32,0])
func le32(_ value:UInt32)->Data { var n=value.littleEndian;return withUnsafeBytes(of:&n){Data($0)} }
ico.append(le32(UInt32(png.count)));ico.append(le32(22));ico.append(png)
try ico.write(to:root.appendingPathComponent("favicon.ico"))
print("Generated text-free OG 1200×630, SVG/PNG/ICO favicon, and Apple touch icon.")
