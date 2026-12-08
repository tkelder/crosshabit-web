/*
 * Standaardinhoud met vaste sleutels (port van Content.kt, plus de startmappen uit Model.kt).
 * Namen en teksten zijn sleutels in de vertaalbestanden ([Tr]).
 */
import { Tr } from './i18n'
import { ALL_DAYS } from './dates'

export class StdHabit {
  readonly key: string; readonly emoji: string; readonly name: Tr; readonly hint: Tr; readonly categoryKey: string
  constructor(key: string, emoji: string, name: Tr, hint: Tr, categoryKey: string) { this.key = key; this.emoji = emoji; this.name = name; this.hint = hint; this.categoryKey = categoryKey }
}
export class StdPerson {
  readonly key: string; readonly emoji: string; readonly name: string; readonly about: Tr; readonly lines: [string, Tr][]; readonly habitKeys: string[]
  constructor(key: string, emoji: string, name: string, about: Tr, lines: [string, Tr][], habitKeys: string[]) {
    this.key = key; this.emoji = emoji; this.name = name; this.about = about; this.lines = lines; this.habitKeys = habitKeys
  }
}
/** Startmappen voor de standaardsuggesties (de groepen uit de oorspronkelijke app). Bewust andere namen dan de categorieën. */
export class StdFolder {
  readonly key: string; readonly name: Tr; readonly habitKeys: string[]
  constructor(key: string, name: Tr, habitKeys: string[]) { this.key = key; this.name = name; this.habitKeys = habitKeys }
}

/** [sleutel, naam]: standaardcategorieën. */
export const STD_CATEGORIES: [string, Tr][] = [["work", new Tr("c_work")], ["holiday", new Tr("c_holiday")], ["leisure", new Tr("c_free_time")]]

export const STD_HABITS: StdHabit[] = [
  new StdHabit("w01", "💻", new Tr("c_start_with_your_most_important_task"), new Tr("c_before_you_open_your_email"), "work"),
  new StdHabit("w02", "⏸️", new Tr("c_take_a_short_break_every_hour"), new Tr("c_stand_up_stretch_look_outside"), "work"),
  new StdHabit("w03", "📥", new Tr("c_tidy_your_inbox"), new Tr("c_fifteen_minutes_is_enough"), "work"),
  new StdHabit("w04", "📝", new Tr("c_plan_tomorrow_before_you_stop"), new Tr("c_three_things_on_a_note"), "work"),
  new StdHabit("w05", "🍱", new Tr("c_have_lunch_away_from_your_desk"), new Tr("c_a_real_break_for_a_moment"), "work"),
  new StdHabit("w06", "🔕", new Tr("c_work_for_an_hour_without_notifications"), new Tr("c_switch_them_off_for_a_while"), "work"),
  new StdHabit("v01", "📸", new Tr("c_take_one_nice_photo_a_day"), new Tr("c_look_around_carefully_first"), "holiday"),
  new StdHabit("v02", "🗺️", new Tr("c_discover_a_new_place"), new Tr("c_a_street_a_path_or_a"), "holiday"),
  new StdHabit("v03", "📔", new Tr("c_write_a_few_lines_in_a"), new Tr("c_what_do_you_want_to_remember"), "holiday"),
  new StdHabit("v04", "🌊", new Tr("c_spend_some_time_by_the_water"), new Tr("c_sea_lake_or_river"), "holiday"),
  new StdHabit("v05", "🛌", new Tr("c_sleep_in_without_an_alarm"), new Tr("c_you_re_on_holiday"), "holiday"),
  new StdHabit("v06", "📴", new Tr("c_a_morning_without_your_phone"), new Tr("c_leave_it_in_your_room"), "holiday"),
  new StdHabit("s01", "🧘", new Tr("c_do_a_calm_yoga_session"), new Tr("c_gently_and_at_your_own_pace"), "leisure"),
  new StdHabit("s02", "♨️", new Tr("c_lie_under_your_infrared_blanket"), new Tr("c_plan_it_into_your_day_or"), "leisure"),
  new StdHabit("s03", "📚", new Tr("c_read_a_book"), new Tr("c_a_few_pages_on_the_sofa"), "leisure"),
  new StdHabit("s04", "🛁", new Tr("c_take_a_warm_bath"), new Tr("c_no_hurry_and_no_phone"), "leisure"),
  new StdHabit("s05", "🌬️", new Tr("c_breathe_calmly_for_5_minutes"), new Tr("c_slowly_in_and_out"), "leisure"),
  new StdHabit("s06", "😌", new Tr("c_take_a_power_nap"), new Tr("c_twenty_minutes_with_your_eyes_closed"), "leisure"),
  new StdHabit("s07", "🍵", new Tr("c_drink_a_cup_of_tea_without"), new Tr("c_just_sit_and_taste_for_a"), "leisure"),
  new StdHabit("s08", "🎧", new Tr("c_listen_to_music_or_an_audiobook"), new Tr("c_lying_down_with_your_eyes_closed"), "leisure"),
  new StdHabit("s09", "🕯️", new Tr("c_do_a_calm_evening_ritual"), new Tr("c_softer_light_screens_off_the_same"), "leisure"),
  new StdHabit("s10", "🚫", new Tr("c_cancel_something_that_is_too_much"), new Tr("c_keeping_space_is_part_of_looking"), "leisure"),
  new StdHabit("s11", "💌", new Tr("c_send_someone_a_kind_message"), new Tr("c_a_compliment_or_thinking_of_you"), "leisure"),
  new StdHabit("s12", "🤝", new Tr("c_do_something_nice_for_someone"), new Tr("c_a_small_gesture_for_no_reason"), "leisure"),
  new StdHabit("s13", "📞", new Tr("c_call_someone_you_miss"), new Tr("c_five_minutes_is_enough"), "leisure"),
  new StdHabit("s14", "🙏", new Tr("c_thank_someone"), new Tr("c_say_why_it_helped_you"), "leisure"),
  new StdHabit("s15", "🪴", new Tr("c_water_the_plants"), new Tr("c_check_which_ones_are_thirsty"), "leisure"),
  new StdHabit("s16", "🧹", new Tr("c_tidy_one_corner"), new Tr("c_starting_small_counts_too"), "leisure"),
  new StdHabit("s17", "🛏️", new Tr("c_make_your_bed"), new Tr("c_a_calm_start_to_the_day"), "leisure"),
  new StdHabit("s18", "🍲", new Tr("c_try_a_new_dish"), new Tr("c_a_new_recipe_every_week_or"), "leisure"),
  new StdHabit("s19", "🥗", new Tr("c_eat_something_green"), new Tr("c_at_lunch_or_dinner"), "leisure"),
  new StdHabit("s20", "💧", new Tr("c_drink_enough_water"), new Tr("c_a_glass_with_every_meal"), "leisure"),
  new StdHabit("s21", "🚶", new Tr("c_walk_outside_for_20_minutes"), new Tr("c_without_your_phone_in_your_hand"), "leisure"),
  new StdHabit("s22", "🙆", new Tr("c_stretch_for_5_minutes"), new Tr("c_neck_shoulders_and_back"), "leisure"),
  new StdHabit("s23", "😴", new Tr("c_go_to_bed_on_time"), new Tr("c_choose_a_fixed_time"), "leisure"),
  new StdHabit("s24", "📖", new Tr("c_read_10_pages"), new Tr("c_paper_or_screen_it_doesn_t"), "leisure"),
  new StdHabit("s25", "📓", new Tr("c_write_down_what_you_re_grateful"), new Tr("c_three_things_briefly"), "leisure"),
  new StdHabit("s26", "📵", new Tr("c_an_hour_without_your_phone"), new Tr("c_leave_it_in_another_room"), "leisure"),
  new StdHabit("s27", "🎬", new Tr("c_watch_a_film_or_an_episode"), new Tr("c_pick_something_you_really_feel_like"), "leisure"),
  new StdHabit("s28", "🎮", new Tr("c_play_a_game"), new Tr("c_without_guilt_it_s_there_for"), "leisure"),
  new StdHabit("s29", "✍️", new Tr("c_write_something"), new Tr("c_a_diary_page_a_short_story"), "leisure"),
  new StdHabit("s30", "🧩", new Tr("c_do_a_puzzle"), new Tr("c_one_piece_at_a_time_is"), "leisure"),
  new StdHabit("s31", "🎲", new Tr("c_play_a_board_game_with_someone"), new Tr("c_or_a_card_game_or_an"), "leisure"),
  new StdHabit("s32", "🎵", new Tr("c_listen_to_a_whole_album"), new Tr("c_from_start_to_finish_doing_nothing"), "leisure"),
  new StdHabit("s33", "🎙️", new Tr("c_listen_to_a_podcast"), new Tr("c_about_something_you_re_curious_about"), "leisure"),
  new StdHabit("s34", "🎨", new Tr("c_colour_or_craft_something"), new Tr("c_it_doesn_t_have_to_be"), "leisure"),
  new StdHabit("s35", "🖍️", new Tr("c_sketch_something_small"), new Tr("c_a_cup_a_plant_a_hand"), "leisure"),
  new StdHabit("s36", "🎸", new Tr("c_practise_music_for_15_minutes"), new Tr("c_a_little_every_day"), "leisure"),
  new StdHabit("s37", "🌍", new Tr("c_learn_five_new_words"), new Tr("c_in_a_language_you_want_to"), "leisure"),
  new StdHabit("p.franklin.1", "🎯", new Tr("c_choose_one_good_intention_every_morning"), new Tr("c_put_your_goal_for_the_day"), "work"),
  new StdHabit("p.franklin.2", "🌇", new Tr("c_look_back_on_your_day_in"), new Tr("c_what_went_well_and_what_will"), "leisure"),
  new StdHabit("p.franklin.3", "🗂️", new Tr("c_put_everything_in_its_place_in"), new Tr("c_a_tidy_start_to_tomorrow"), "leisure"),
  new StdHabit("p.franklin.4", "🕙", new Tr("c_go_to_bed_at_22_00"), new Tr("c_a_fixed_time_keeps_your_rhythm"), "leisure"),
  new StdHabit("p.darwin.1", "⏱️", new Tr("c_work_in_blocks_of_90_minutes"), new Tr("c_then_a_break_then_the_next"), "work"),
  new StdHabit("p.darwin.2", "🔄", new Tr("c_walk_the_same_loop_every_day"), new Tr("c_preferably_at_the_same_time"), "leisure"),
  new StdHabit("p.darwin.4", "♟️", new Tr("c_play_a_game_in_the_evening"), new Tr("c_a_calm_end_to_the_day"), "leisure"),
  new StdHabit("p.kant.1", "⏰", new Tr("c_get_up_at_the_same_time"), new Tr("c_same_time_weekends_too"), "leisure"),
  new StdHabit("p.kant.2", "🌞", new Tr("c_start_the_day_with_tea"), new Tr("c_calm_first_then_work"), "leisure"),
  new StdHabit("p.kant.3", "🕰️", new Tr("c_walk_at_a_fixed_time_every"), new Tr("c_even_when_the_weather_is_bad"), "leisure"),
  new StdHabit("p.murakami.1", "🖋️", new Tr("c_write_first_thing_in_the_morning"), new Tr("c_before_the_day_distracts_you"), "work"),
  new StdHabit("p.murakami.2", "🏃", new Tr("c_go_running_or_swimming"), new Tr("c_every_day_at_a_calm_pace"), "leisure"),
  new StdHabit("p.murakami.3", "📻", new Tr("c_listen_to_music_in_the_afternoon"), new Tr("c_without_doing_anything_else"), "leisure"),
  new StdHabit("p.murakami.4", "🕘", new Tr("c_go_to_bed_at_21_00"), new Tr("c_getting_up_early_starts_in_the"), "leisure"),
  new StdHabit("p.beethoven.1", "☕", new Tr("c_make_your_morning_coffee_mindfully"), new Tr("c_one_calm_ritual_to_start"), "leisure"),
  new StdHabit("p.beethoven.2", "🗒️", new Tr("c_take_a_long_walk_with_a"), new Tr("c_write_ideas_down_straight_away"), "leisure"),
  new StdHabit("p.beethoven.3", "💡", new Tr("c_write_ideas_down_straight_away_2"), new Tr("c_that_way_you_don_t_lose"), "leisure"),
  new StdHabit("p.vangogh.1", "🖌️", new Tr("c_paint_or_sketch_outside_every_day"), new Tr("c_look_closely_and_don_t_make"), "leisure"),
  new StdHabit("p.vangogh.2", "✉️", new Tr("c_write_a_real_letter_in_the"), new Tr("c_to_someone_you_like_to_talk"), "leisure"),
  new StdHabit("p.vangogh.3", "🌅", new Tr("c_work_in_the_morning_light"), new Tr("c_the_best_light_comes_early"), "work"),
  new StdHabit("p.monet.1", "🌿", new Tr("c_tend_your_garden_or_plants_every"), new Tr("c_a_few_minutes_is_enough"), "leisure"),
  new StdHabit("p.monet.2", "👀", new Tr("c_look_at_the_light_mindfully_every"), new Tr("c_step_outside_for_a_moment_and"), "leisure"),
  new StdHabit("p.monet.3", "🖼️", new Tr("c_work_on_one_subject_at_different"), new Tr("c_same_place_different_light"), "leisure"),
  new StdHabit("p.davinci.1", "📒", new Tr("c_always_carry_a_notebook"), new Tr("c_draw_and_write_what_you_notice"), "leisure"),
  new StdHabit("p.davinci.2", "🔎", new Tr("c_look_at_something_in_nature_for"), new Tr("c_a_leaf_water_a_bird"), "leisure"),
  new StdHabit("p.davinci.3", "❓", new Tr("c_make_a_list_of_questions_to"), new Tr("c_one_new_question_every_day"), "work"),
  new StdHabit("p.einstein.1", "🌛", new Tr("c_get_plenty_of_sleep"), new Tr("c_going_to_bed_early_is_smart"), "leisure"),
  new StdHabit("p.einstein.2", "🎻", new Tr("c_make_music_every_day"), new Tr("c_a_quarter_of_an_hour_is"), "leisure"),
  new StdHabit("p.einstein.3", "💭", new Tr("c_walk_to_think"), new Tr("c_take_a_question_along_with_you"), "leisure"),
  new StdHabit("p.einstein.4", "⛵", new Tr("c_make_time_for_a_hobby_without"), new Tr("c_just_for_fun"), "leisure"),
  new StdHabit("p.gandhi.1", "🕊️", new Tr("c_start_the_day_with_a_moment"), new Tr("c_before_your_phone_before_the_news"), "leisure"),
  new StdHabit("p.gandhi.2", "🧶", new Tr("c_do_something_with_your_hands_every"), new Tr("c_spinning_knitting_or_repairing_something"), "leisure"),
  new StdHabit("p.gandhi.3", "🤫", new Tr("c_keep_an_hour_or_a_day"), new Tr("c_no_talking_no_screens"), "leisure"),
  new StdHabit("p.gandhi.4", "🌄", new Tr("c_walk_every_morning"), new Tr("c_a_calm_start"), "leisure"),
  new StdHabit("p.tesla.1", "🧠", new Tr("c_think_everything_through_in_your_head"), new Tr("c_picture_it_before_you_begin"), "work"),
  new StdHabit("p.tesla.2", "🐦", new Tr("c_feed_the_birds_in_the_park"), new Tr("c_a_quarter_of_an_hour_outside"), "leisure"),
  new StdHabit("p.tesla.3", "🌆", new Tr("c_take_a_long_evening_walk"), new Tr("c_to_clear_your_head"), "leisure"),
  new StdHabit("p.armstrong.1", "📋", new Tr("c_make_a_checklist_for_important_tasks"), new Tr("c_that_way_you_don_t_forget"), "work"),
  new StdHabit("p.armstrong.2", "🔁", new Tr("c_practise_the_hardest_part_again_and"), new Tr("c_repetition_makes_you_calm"), "work"),
  new StdHabit("p.armstrong.3", "🎓", new Tr("c_study_your_field_in_the_evening"), new Tr("c_a_quarter_of_an_hour_is_2"), "work"),
  new StdHabit("p.dahl.1", "✏️", new Tr("c_sharpen_your_pencils_before_you_start"), new Tr("c_a_small_ritual_to_begin"), "work"),
  new StdHabit("p.dahl.2", "🛖", new Tr("c_work_in_your_own_fixed_spot"), new Tr("c_a_corner_that_s_just_for"), "work"),
  new StdHabit("p.dahl.3", "⌛", new Tr("c_write_for_two_hours_in_the"), new Tr("c_stop_in_time_and_come_back"), "work"),
  new StdHabit("p.dahl.4", "💤", new Tr("c_take_an_afternoon_nap"), new Tr("c_lie_down_for_a_bit_after"), "leisure"),
  new StdHabit("p.dali.1", "🔑", new Tr("c_take_a_short_nap_with_a"), new Tr("c_when_the_key_drops_you_wake"), "leisure"),
  new StdHabit("p.dali.2", "☀️", new Tr("c_work_in_the_best_daylight"), new Tr("c_put_your_table_or_easel_by"), "work"),
  new StdHabit("p.dali.3", "😊", new Tr("c_start_the_day_enjoying_who_you"), new Tr("c_when_you_get_up_name_one"), "leisure"),
  new StdHabit("p.kafka.1", "🤸", new Tr("c_do_ten_minutes_of_exercises_at"), new Tr("c_fresh_air_and_a_bit_of"), "leisure"),
  new StdHabit("p.kafka.2", "👫", new Tr("c_take_an_evening_walk_with_a"), new Tr("c_an_hour_or_on_your_own"), "leisure"),
  new StdHabit("p.kafka.3", "🌃", new Tr("c_write_in_the_evening_when_it"), new Tr("c_even_after_an_ordinary_working_day"), "leisure"),
  new StdHabit("p.babbage.1", "🔢", new Tr("c_count_and_note_down_something_you"), new Tr("c_a_few_numbers_a_day_say"), "leisure"),
  new StdHabit("p.babbage.2", "⚙️", new Tr("c_spend_an_hour_on_your_own"), new Tr("c_one_step_further_however_small"), "work"),
  new StdHabit("p.babbage.3", "🥂", new Tr("c_invite_people_for_an_evening_of"), new Tr("c_once_a_week_on_saturday"), "leisure"),
]
export const STD_HABIT_BY_KEY: Record<string, StdHabit> = Object.fromEntries(STD_HABITS.map(h => [h.key, h]))
/** Standaardhabit bij deze sleutel (null/onbekend = undefined). */
export function stdHabit(key: string | null | undefined): StdHabit | undefined {
  return key != null && Object.prototype.hasOwnProperty.call(STD_HABIT_BY_KEY, key) ? STD_HABIT_BY_KEY[key] : undefined
}

export const STD_PEOPLE: StdPerson[] = [
  new StdPerson("franklin", "📜", "Benjamin Franklin", new Tr("c_statesman_and_inventor_1706_1790"),
    [["05:00", new Tr("c_get_up_wash_and_choose_an")], ["08:00", new Tr("c_work_2")], ["12:00", new Tr("c_read_do_the_accounts_and_have")], ["14:00", new Tr("c_work_2")], ["18:00", new Tr("c_put_everything_in_its_place_dinner")], ["21:00", new Tr("c_look_back_what_good_have_i")], ["22:00", new Tr("c_sleep")]],
    ["p.franklin.1", "p.franklin.2", "p.franklin.3", "p.franklin.4"]),
  new StdPerson("darwin", "🐢", "Charles Darwin", new Tr("c_naturalist_1809_1882"),
    [["07:45", new Tr("c_short_walk_and_breakfast")], ["08:00", new Tr("c_first_90_minute_work_block")], ["09:30", new Tr("c_read_letters")], ["10:30", new Tr("c_second_work_block")], ["12:00", new Tr("c_walk_his_own_sand_path_with")], ["13:00", new Tr("c_lunch_and_writing_letters")], ["15:00", new Tr("c_rest_with_a_book_or_being")], ["16:30", new Tr("c_last_one_hour_work_block")], ["18:00", new Tr("c_dinner_board_game_and_reading")]],
    ["p.darwin.1", "p.darwin.2", "s06", "p.darwin.4"]),
  new StdPerson("kant", "🧠", "Immanuel Kant", new Tr("c_philosopher_1724_1804"),
    [["05:00", new Tr("c_get_up_drink_tea_and_think")], ["07:00", new Tr("c_teach_and_write")], ["13:00", new Tr("c_hot_meal_with_guests_and_conversation")], ["15:30", new Tr("c_daily_walk_so_punctual_that_neighbours")], ["19:00", new Tr("c_reading_and_quiet_work")], ["22:00", new Tr("c_sleep")]],
    ["p.kant.1", "p.kant.2", "p.kant.3"]),
  new StdPerson("murakami", "🏃", "Haruki Murakami", new Tr("c_writer_born_1949"),
    [["04:00", new Tr("c_get_up")], ["04:30", new Tr("c_write_for_five_to_six_hours")], ["10:00", new Tr("c_run_ten_kilometres_or_swim_1500")], ["12:00", new Tr("c_read_and_listen_to_music")], ["21:00", new Tr("c_sleep")]],
    ["p.murakami.1", "p.murakami.2", "p.murakami.3", "p.murakami.4"]),
  new StdPerson("beethoven", "🎼", "Ludwig van Beethoven", new Tr("c_composer_1770_1827"),
    [["06:00", new Tr("c_get_up_and_make_coffee_reportedly")], ["07:00", new Tr("c_compose_at_his_desk")], ["14:00", new Tr("c_lunch")], ["15:00", new Tr("c_long_walk_with_a_sketchbook_in")], ["19:00", new Tr("c_reading_or_the_newspaper_sometimes_a")], ["22:00", new Tr("c_sleep")]],
    ["p.beethoven.1", "p.beethoven.2", "p.beethoven.3"]),
  new StdPerson("vangogh", "🌻", "Vincent van Gogh", new Tr("c_painter_1853_1890"),
    [["05:30", new Tr("c_get_up_and_go_out_at")], ["12:00", new Tr("c_eat_and_paint_in_the_bright")], ["16:00", new Tr("c_sketch_or_finish_work_in_the")], ["20:00", new Tr("c_write_letters_mostly_to_his_brother")], ["22:00", new Tr("c_read_and_sleep")]],
    ["p.vangogh.1", "p.vangogh.2", "p.vangogh.3"]),
  new StdPerson("monet", "🌸", "Claude Monet", new Tr("c_painter_1840_1926"),
    [["04:00", new Tr("c_get_up_and_look_at_the")], ["05:00", new Tr("c_breakfast_and_paint_one_canvas_per")], ["11:30", new Tr("c_lunch")], ["13:00", new Tr("c_paint_or_garden_in_giverny")], ["19:30", new Tr("c_dinner_and_conversation")], ["21:00", new Tr("c_sleep")]],
    ["p.monet.1", "p.monet.2", "p.monet.3"]),
  new StdPerson("davinci", "🖋️", "Leonardo da Vinci", new Tr("c_artist_and_inventor_1452_1519"),
    [["06:00", new Tr("c_work_on_paintings_by_daylight")], ["12:00", new Tr("c_walk_and_look_at_things_notebook")], ["14:00", new Tr("c_draw_and_investigate_water_birds_the")], ["18:00", new Tr("c_make_lists_of_questions_and_things")], ["21:00", new Tr("c_work_out_sketches_and_notes")]],
    ["p.davinci.1", "p.davinci.2", "p.davinci.3"]),
  new StdPerson("einstein", "⚛️", "Albert Einstein", new Tr("c_physicist_1879_1955"),
    [["08:00", new Tr("c_breakfast_and_walk_to_work")], ["10:00", new Tr("c_think_and_calculate_at_the_office")], ["13:00", new Tr("c_lunch_at_home_and_an_afternoon")], ["15:00", new Tr("c_more_work_tea_and_conversations")], ["18:30", new Tr("c_dinner_then_play_the_violin")], ["23:00", new Tr("c_sleep_reportedly_about_ten_hours_a")]],
    ["p.einstein.1", "p.einstein.2", "p.einstein.3", "p.einstein.4"]),
  new StdPerson("gandhi", "🕊️", "Mahatma Gandhi", new Tr("c_independence_leader_1869_1948"),
    [["04:00", new Tr("c_get_up_and_pray")], ["06:00", new Tr("c_walk")], ["08:00", new Tr("c_simple_breakfast_and_work_in_the")], ["11:00", new Tr("c_an_hour_of_spinning_at_the")], ["14:00", new Tr("c_read_write_and_answer_letters")], ["19:00", new Tr("c_evening_prayer")], ["21:00", new Tr("c_sleep_one_day_a_week_he")]],
    ["p.gandhi.1", "p.gandhi.2", "p.gandhi.3", "p.gandhi.4"]),
  new StdPerson("tesla", "⚡", "Nikola Tesla", new Tr("c_inventor_1856_1943"),
    [["10:00", new Tr("c_get_up_and_invent_things_in")], ["12:00", new Tr("c_work_in_the_lab_or_on")], ["17:00", new Tr("c_long_walk_often_several_hours")], ["20:00", new Tr("c_dinner_at_his_hotel_reportedly_always")], ["22:00", new Tr("c_back_to_work_until_late")]],
    ["p.tesla.1", "p.tesla.2", "p.tesla.3"]),
  new StdPerson("armstrong", "🚀", "Neil Armstrong", new Tr("c_astronaut_1930_2012"),
    [["07:00", new Tr("c_breakfast_and_off_to_the_training")], ["08:30", new Tr("c_practise_in_the_simulator_the_same")], ["13:00", new Tr("c_lunch_and_learn_geology_or_engineering")], ["14:00", new Tr("c_fly_a_jet_to_stay_sharp")], ["18:00", new Tr("c_go_through_checklists_and_procedures")], ["22:00", new Tr("c_sleep")]],
    ["p.armstrong.1", "p.armstrong.2", "p.armstrong.3"]),
  new StdPerson("dahl", "🍫", "Roald Dahl", new Tr("c_writer_1916_1990"),
    [["10:00", new Tr("c_sharpen_six_pencils_and_write_in")], ["12:00", new Tr("c_lunch")], ["13:30", new Tr("c_afternoon_nap")], ["16:00", new Tr("c_tea_then_more_writing")], ["18:00", new Tr("c_stop_and_have_a_drink_before")]],
    ["p.dahl.1", "p.dahl.2", "p.dahl.3", "p.dahl.4"]),
  new StdPerson("dali", "🕰️", "Salvador Dalí", new Tr("c_painter_1904_1989"),
    [["07:00", new Tr("c_get_up_every_morning_upon_awakening")], ["08:00", new Tr("c_paint_in_his_studio_in_portlligat")], ["13:00", new Tr("c_one_hour_for_lunch_and_a")], ["14:00", new Tr("c_paint_on_sometimes_a_short_nap")], ["20:00", new Tr("c_stop_when_the_daylight_fades")]],
    ["p.dali.1", "p.dali.2", "p.dali.3"]),
  new StdPerson("kafka", "🪲", "Franz Kafka", new Tr("c_writer_1883_1924"),
    [["08:00", new Tr("c_work_at_the_insurance_office_until")], ["14:30", new Tr("c_lunch")], ["15:30", new Tr("c_sleep_until_half_past_seven")], ["19:30", new Tr("c_ten_minutes_of_exercises_at_the")], ["19:45", new Tr("c_an_hour_s_walk_alone_or")], ["21:00", new Tr("c_dinner_with_his_family")], ["22:30", new Tr("c_write_until_one_two_or_three")]],
    ["p.kafka.1", "p.kafka.2", "p.kafka.3"]),
  new StdPerson("babbage", "🧮", "Charles Babbage", new Tr("c_mathematician_and_inventor_1791_1871"),
    [],
    ["p.babbage.1", "p.babbage.2", "p.babbage.3"]),
]
export const STD_PERSON_BY_KEY: Record<string, StdPerson> = Object.fromEntries(STD_PEOPLE.map(p => [p.key, p]))
export function stdPerson(key: string | null | undefined): StdPerson | undefined {
  return key != null && Object.prototype.hasOwnProperty.call(STD_PERSON_BY_KEY, key) ? STD_PERSON_BY_KEY[key] : undefined
}

/**
 * 4.9: aanbevolen tijden en dagen voor de habits van bekende personen (1 = maandag … 7 = zondag).
 * Sleutel "habit@persoon" voor een gedeelde standaardhabit.
 */
const WEEKDAYS: ReadonlySet<number> = new Set([1, 2, 3, 4, 5])
export const PERSON_REC: Record<string, [string[], ReadonlySet<number>]> = {
  "p.franklin.1": [["06:00"], ALL_DAYS],
  "p.franklin.2": [["21:00"], ALL_DAYS],
  "p.franklin.3": [["20:00"], ALL_DAYS],
  "p.franklin.4": [["22:00"], ALL_DAYS],
  "p.darwin.1": [["08:00"], WEEKDAYS],
  "p.darwin.2": [["12:00"], ALL_DAYS],
  "s06@darwin": [["15:00"], ALL_DAYS],
  "p.darwin.4": [["20:00"], ALL_DAYS],
  "p.kant.1": [["05:00"], ALL_DAYS],
  "p.kant.2": [["05:15"], ALL_DAYS],
  "p.kant.3": [["15:30"], ALL_DAYS],
  "p.murakami.1": [["05:00"], ALL_DAYS],
  "p.murakami.2": [["16:00"], ALL_DAYS],
  "p.murakami.3": [["17:00"], ALL_DAYS],
  "p.murakami.4": [["21:00"], ALL_DAYS],
  "p.beethoven.1": [["06:00"], ALL_DAYS],
  "p.beethoven.2": [["15:00"], ALL_DAYS],
  "p.vangogh.1": [["09:00"], ALL_DAYS],
  "p.vangogh.2": [["20:00"], new Set([7])],
  "p.vangogh.3": [["07:00"], ALL_DAYS],
  "p.monet.1": [["08:00"], ALL_DAYS],
  "p.monet.2": [["07:00"], ALL_DAYS],
  "p.monet.3": [["10:00", "16:00"], new Set([6])],
  "p.davinci.2": [["12:30"], ALL_DAYS],
  "p.davinci.3": [["18:00"], ALL_DAYS],
  "p.einstein.1": [["22:00"], ALL_DAYS],
  "p.einstein.2": [["19:30"], ALL_DAYS],
  "p.einstein.3": [["16:00"], ALL_DAYS],
  "p.einstein.4": [["14:00"], new Set([6])],
  "p.gandhi.1": [["06:00"], ALL_DAYS],
  "p.gandhi.2": [["11:00"], ALL_DAYS],
  "p.gandhi.3": [["09:00"], new Set([1])],
  "p.gandhi.4": [["07:00"], ALL_DAYS],
  "p.tesla.1": [[], WEEKDAYS],
  "p.tesla.2": [["12:00"], ALL_DAYS],
  "p.tesla.3": [["19:00"], ALL_DAYS],
  "p.armstrong.1": [["08:00"], WEEKDAYS],
  "p.armstrong.2": [["10:00"], WEEKDAYS],
  "p.armstrong.3": [["20:00"], WEEKDAYS],
  "p.dahl.1": [["10:00"], WEEKDAYS],
  "p.dahl.2": [[], WEEKDAYS],
  "p.dahl.3": [["10:00"], WEEKDAYS],
  "p.dahl.4": [["13:30"], ALL_DAYS],
  "p.dali.1": [["14:00"], ALL_DAYS],
  "p.dali.2": [["09:00"], ALL_DAYS],
  "p.dali.3": [["07:00"], ALL_DAYS],
  "p.kafka.1": [["19:30"], ALL_DAYS],
  "p.kafka.2": [["19:45"], ALL_DAYS],
  "p.kafka.3": [["22:00"], ALL_DAYS],
  "p.babbage.1": [["08:00"], ALL_DAYS],
  "p.babbage.2": [["10:00"], WEEKDAYS],
  "p.babbage.3": [["20:00"], new Set([6])],
}

/** 5.5: de iconen die in 5.4 dubbel waren (zie Db.migrateIcons55); een zelf gekozen icoon blijft altijd staan. */
export const OLD_ICONS_54: Record<string, string> = {
  "v06": "📵",
  "s22": "🧘",
  "s35": "✏️",
  "p.franklin.1": "🌅",
  "p.franklin.2": "📓",
  "p.franklin.3": "🧹",
  "p.franklin.4": "😴",
  "p.darwin.2": "🚶",
  "p.darwin.4": "🎲",
  "p.kant.2": "🍵",
  "p.kant.3": "🚶",
  "p.murakami.1": "✍️",
  "p.murakami.3": "🎧",
  "p.murakami.4": "😴",
  "p.beethoven.2": "🚶",
  "p.beethoven.3": "📓",
  "p.vangogh.1": "🎨",
  "p.monet.3": "🎨",
  "p.davinci.1": "📓",
  "p.davinci.3": "📋",
  "p.einstein.1": "😴",
  "p.einstein.3": "🚶",
  "p.gandhi.1": "🙏",
  "p.tesla.2": "🕊️",
  "p.tesla.3": "🚶",
  "p.armstrong.3": "📚",
  "p.dahl.3": "⏱️",
  "p.dahl.4": "🛌",
  "p.kafka.2": "🚶",
  "p.kafka.3": "✍️",
}

/** 5.5: vaste sorteersleutels (achternaam, dan voornaam) voor de bekende personen. */
export const STD_SORT_KEYS: Record<string, string> = {
  "franklin": "Franklin Benjamin",
  "darwin": "Darwin Charles",
  "kant": "Kant Immanuel",
  "murakami": "Murakami Haruki",
  "beethoven": "Beethoven Ludwig",
  "vangogh": "Gogh Vincent",
  "monet": "Monet Claude",
  "davinci": "Vinci Leonardo",
  "einstein": "Einstein Albert",
  "gandhi": "Gandhi Mahatma",
  "tesla": "Tesla Nikola",
  "armstrong": "Armstrong Neil",
  "dahl": "Dahl Roald",
  "dali": "Dalí Salvador",
  "kafka": "Kafka Franz",
  "babbage": "Babbage Charles",
}

function keys(prefix: string, from: number, to: number): string[] {
  const out: string[] = []
  for (let i = from; i <= to; i++) out.push(prefix + String(i).padStart(2, '0'))
  return out
}
export const STD_FOLDERS: StdFolder[] = [
  new StdFolder("rest", new Tr("rest"), keys("s", 1, 10)), new StdFolder("kind", new Tr("kindness"), keys("s", 11, 14)),
  new StdFolder("home", new Tr("home"), keys("s", 15, 17)), new StdFolder("food", new Tr("food"), keys("s", 18, 20)),
  new StdFolder("body", new Tr("body"), keys("s", 21, 23)), new StdFolder("mind", new Tr("mind"), keys("s", 24, 26)),
  new StdFolder("fun", new Tr("fun"), keys("s", 27, 34)), new StdFolder("creative", new Tr("creative"), keys("s", 35, 37)),
  new StdFolder("workideas", new Tr("work_ideas"), keys("w", 1, 6)), new StdFolder("holidayideas", new Tr("holiday_ideas"), keys("v", 1, 6)),
]

/** Standaardicoon van een persoon (ook als het toestel een gekozen emoji niet kan tonen). */
export const DEFAULT_PERSON_ICON = "🌱"
