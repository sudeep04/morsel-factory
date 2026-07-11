UPDATE food_entries SET meal_slot = CASE
  WHEN EXTRACT(HOUR FROM logged_at AT TIME ZONE 'Asia/Kolkata') < 11 THEN 'breakfast'
  WHEN EXTRACT(HOUR FROM logged_at AT TIME ZONE 'Asia/Kolkata') < 15 THEN 'lunch'
  WHEN EXTRACT(HOUR FROM logged_at AT TIME ZONE 'Asia/Kolkata') < 19 THEN 'snacks'
  ELSE 'dinner'
END WHERE meal_slot IS NULL;
