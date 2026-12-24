import hunt from './scenes/hunt.svg'
import lantern from './scenes/lantern.png'
import rpg from './scenes/rpg.svg'
import shop from './scenes/shop.svg'

/** 보기 게임의 첫 장면. */
const SCENES: Record<string, string> = { hunt, lantern, rpg, shop }

export const hasScene = (name: string): boolean => name in SCENES

export function SceneArt({ name }: { name: string }) {
  if (!hasScene(name)) return null
  return <img className="scene" src={SCENES[name]} alt="첫 장면" draggable={false} />
}
