import { changeGenre, toggleMixedGenre } from '../../shared/genre'
import { GENRE_INFO, genreInfo, SHAPE_INFO } from '../../shared/genres'
import { josa } from '../../shared/korean'
import { activeUnits } from '../../shared/level'
import { GENRES, type Genre } from '../../shared/plan'
import { usePlan } from '../plan/context'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'

const CHOICES: (Genre | null)[] = [...GENRES, null]

export function GenreMenu() {
  const { plan, edit, say, setShapeAt } = usePlan()
  const main = plan.genres[0] ?? null
  const label = plan.genres.map((genre) => GENRE_INFO[genre].label).join(' + ') || '장르 아직 모름'

  const pick = (genre: Genre | null): void => {
    if (genre === main) return
    const next = changeGenre(plan, genre)
    edit((before) => changeGenre(before, genre), '장르 바꾸기')
    setShapeAt(0)
    const count = activeUnits(next).length
    if (count) say(`레벨이 「${SHAPE_INFO[next.level.shapes[0]].label}」 모양이 되었습니다. ${josa(next.words.unit, '은', '는')} ${count}개 그대로입니다`)
  }

  return (
    <Popover className="genre-menu" buttonClass="genre-button" title="장르 바꾸기" label={<>{label}<Icon name="down" size={13} /></>}>
      {() => (
        <>
          <h3>장르</h3>
          <p className="dim-text">바꾸면 레벨의 모양과 부르는 이름이 달라집니다. 적어 둔 내용은 그대로 남습니다.</p>
          {CHOICES.map((genre) => {
            const info = genreInfo(genre)
            const mixed = genre !== null && plan.genres.includes(genre)
            return (
              <div key={genre ?? 'none'} className={`genre-row ${genre === main ? 'on' : ''}`}>
                <button aria-current={genre === main ? 'true' : undefined} onClick={() => pick(genre)}>
                  <Icon name={info.shape} size={18} /><b>{info.label}</b><span>{SHAPE_INFO[info.shape].label}. {info.words.unit}, {info.words.item}, {info.words.foe}</span>
                </button>
                {genre === main && <em>지금</em>}
                {genre !== null && main !== null && genre !== main && <button className={`mix ${mixed ? 'on' : ''}`} aria-pressed={mixed} onClick={() => edit((before) => toggleMixedGenre(before, genre), '장르 섞기')}>{mixed ? '섞음' : '섞기'}</button>}
              </div>
            )
          })}
        </>
      )}
    </Popover>
  )
}
