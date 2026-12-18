# Fare/time trip record guide

Version: 2

This guide tells the agent when a tracked trip record is ready to decide on.

## R1 - Ready to decide
A tracked trip record is COMPLETE only if it has ALL of these fields, each with a value: route, travel_date, budget_usd, lowest_today_usd, booking_deadline.

## R2 - First missing field
If the record is not complete under R1, name the FIRST required field that is missing, following the order of the list in R1.
